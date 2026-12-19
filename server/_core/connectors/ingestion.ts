import { normaliseDomain, hostMatchesDomain } from "../approvedDomain";
import { and, desc, eq, gt, inArray, notInArray } from "drizzle-orm";
import {
  opportunities,
  opportunityOrganisations,
  opportunitySources,
  listingSubmissions,
  opportunitySyncRuns,
  organisations,
  type Opportunity,
  type OpportunitySource,
} from "../../../drizzle/schema";
import type { CanonicalOpportunity, SyncResult, SyncOptions } from "./base";
import { hasUkLocationOrRemoteEligibility } from "@shared/location-eligibility";
import { createConnector, resolveConnectorConfig } from "./registry";
import { getDb } from "../../db";
import {
  changedMaterialOpportunityFields,
  invalidateOpportunityVerification,
  recordVerificationEvent,
} from "../../db/opportunities";

const DEFAULT_MAX_PAGES = 100;
const DEFAULT_PAGE_SIZE = 50;
const DRY_RUN_MAX_PAGES = 20;
const DRY_RUN_MAX_PAGE_SIZE = 50;
const DRY_RUN_MAX_RECORDS = 1000;
const DRY_RUN_MAX_RESPONSE_BYTES = 256 * 1024;
const DRY_RUN_MAX_RECORD_BYTES = 256 * 1024;
const DRY_RUN_CHECK_CONCURRENCY = 5;
const DRY_RUN_SOURCE_GATE_REASONS = new Set([
  "source automation disabled",
  "written republishing permission evidence",
  "active healthy source",
]);

export function normalizeCountryCode(value: string | null | undefined) {
  const normalized = value?.trim().toUpperCase();
  return normalized && /^[A-Z]{2}$/.test(normalized) ? normalized : null;
}

export function normalizeLocationLabel(value: string | null | undefined) {
  const normalized = value?.trim();
  if (!normalized) return null;
  return Array.from(normalized).slice(0, 120).join("") || null;
}

export function getManualSyncSkipReason(
  source: Pick<OpportunitySource, "manualOnly" | "type" | "connectorId">
) {
  if (source.manualOnly || source.type === "manual")
    return "manual_source" as const;
  if (!source.connectorId) return "manual_only_no_connector" as const;
  return null;
}

function redactDiagnostic(value: unknown) {
  const error = value as {
    message?: unknown;
    cause?: { message?: unknown; code?: unknown };
  };
  const message =
    typeof error?.cause?.message === "string"
      ? `${error.cause.code ?? "database_error"}: ${error.cause.message}`
      : value instanceof Error
        ? value.message
        : String(value);
  return message
    .replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, "[redacted database URL]")
    .replace(/(password|secret|token|key)([=:])\s*[^\s,;]+/gi, "$1$2[redacted]")
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, 500);
}

function isUniqueViolation(value: unknown) {
  const error = value as {
    code?: unknown;
    cause?: { code?: unknown };
  } | null;
  return error?.code === "23505" || error?.cause?.code === "23505";
}

async function finalizeSyncRun(
  db: any,
  runId: string,
  result: {
    status:
      | "success"
      | "partial"
      | "failed"
      | "rejected_for_safety"
      | "skipped";
    completedAt: Date;
    fetchedCount: number;
    insertedCount: number;
    updatedCount: number;
    skippedCount: number;
    closedCount: number;
    errorCount: number;
    pagesFetched: number;
    warnings: SyncResult["warnings"];
    errors: SyncResult["errors"];
    safetyDecision?: string;
    safetyReason?: string;
  }
) {
  await db
    .update(opportunitySyncRuns)
    .set({
      ...result,
      safetyReason: result.safetyReason?.slice(0, 2000) ?? null,
      warnings: result.warnings.slice(0, 20),
      errors: result.errors.slice(0, 20),
    })
    .where(eq(opportunitySyncRuns.id, runId));
}

function toOpportunityValues(
  sourceId: string,
  item: CanonicalOpportunity,
  now: Date
) {
  return {
    title: item.title,
    description: item.description,
    summary: item.summary ?? null,
    type: item.type as Opportunity["type"],
    category: item.category ?? null,
    route: item.route ?? null,
    status: "draft" as const,
    location: item.location ?? null,
    district: item.district ?? null,
    townCity: normalizeLocationLabel(item.townCity),
    region: normalizeLocationLabel(item.region),
    countryCode: normalizeCountryCode(item.countryCode),
    workplaceLatitude:
      item.workplaceLatitude == null ? null : String(item.workplaceLatitude),
    workplaceLongitude:
      item.workplaceLongitude == null ? null : String(item.workplaceLongitude),
    deliveryMethod: item.deliveryMethod ?? null,
    isRemoteEligible: item.isRemoteEligible ?? false,
    minAge: item.minAge ?? null,
    maxAge: item.maxAge ?? null,
    educationRequirements: item.educationRequirements ?? null,
    qualificationRequirements: item.qualificationRequirements ?? null,
    requiredSkills: item.requiredSkills ?? [],
    salaryMin: item.salaryMin?.toString() ?? null,
    salaryMax: item.salaryMax?.toString() ?? null,
    compensationText: item.compensationText ?? null,
    applicationOpensAt: item.applicationOpensAt ?? null,
    applicationDeadlineAt: item.applicationDeadlineAt ?? null,
    startDateAt: item.startDateAt ?? null,
    expiresAt: item.expiresAt ?? null,
    externalApplicationUrl: item.externalApplicationUrl ?? null,
    applicationInstructions: item.applicationInstructions ?? null,
    classificationNeedsReview: item.classificationNeedsReview ?? false,
    sourceId,
    sourceRecordId: item.sourceRecordId,
    canonicalUrl: item.canonicalUrl,
    isPublished: false,
    verifiedBy: null,
    verifiedAt: null,
    publishedAt: null,
    updatedAt: now,
  };
}

const WARWICKSHIRE_DISTRICTS = new Set([
  "North Warwickshire",
  "Nuneaton & Bedworth",
  "Rugby",
  "Warwick",
  "Stratford-on-Avon",
]);

function parseHttpsUrl(value: string | null | undefined) {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" ? url : null;
  } catch {
    return null;
  }
}

function levenshteinDistance(left: string, right: string) {
  const row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    let diagonal = row[0];
    row[0] = i;
    for (let j = 1; j <= right.length; j += 1) {
      const above = row[j];
      row[j] =
        left[i - 1] === right[j - 1]
          ? diagonal
          : Math.min(row[j - 1] + 1, above + 1, diagonal + 1);
      diagonal = above;
    }
  }
  return row[right.length];
}

function suspiciousDomain(host: string, approvedDomains: string[]) {
  const label = normaliseDomain(host).split(".")[0] ?? "";
  return approvedDomains.some(domain => {
    const approvedLabel = normaliseDomain(domain).split(".")[0] ?? "";
    return (
      label !== approvedLabel &&
      approvedLabel.length >= 4 &&
      levenshteinDistance(label, approvedLabel) <= 1
    );
  });
}

type PublicationUrlContext = { organisationWebsite?: string | null };

function publicationDomains(
  source: OpportunitySource,
  context: PublicationUrlContext
) {
  const domains = [
    ...(source.approvedDomains ?? []),
    ...(source.approvedRecruitmentProviderDomains ?? []),
  ].map(normaliseDomain);
  const employerUrl = parseHttpsUrl(context.organisationWebsite);
  if (employerUrl) domains.push(employerUrl.hostname.toLowerCase());
  return [...new Set(domains.filter(Boolean))];
}

function urlMatchesPublicationDomain(
  value: string | null | undefined,
  source: OpportunitySource,
  context: PublicationUrlContext
) {
  const url = parseHttpsUrl(value);
  if (!url) return { ok: false, suspicious: false };
  const domains = publicationDomains(source, context);
  const ok = domains.some(domain => hostMatchesDomain(url.hostname, domain));
  return {
    ok,
    suspicious: !ok && suspiciousDomain(url.hostname, domains),
  };
}

export async function validatePublicationUrlDestinations(
  values: ReturnType<typeof toOpportunityValues>,
  source: OpportunitySource,
  context: PublicationUrlContext = {}
) {
  const failures: string[] = [];
  const domains = publicationDomains(source, context);
  for (const value of [values.canonicalUrl, values.externalApplicationUrl]) {
    const parsed = parseHttpsUrl(value);
    if (!parsed) continue;
    try {
      const response = await fetch(parsed.toString(), {
        method: "HEAD",
        redirect: "follow",
        signal: AbortSignal.timeout(5000),
      });
      const destination = parseHttpsUrl(response.url || parsed.toString());
      if (
        !destination ||
        !domains.some(domain => hostMatchesDomain(destination.hostname, domain))
      ) {
        failures.push("validated HTTPS redirect destination");
      }
    } catch {
      failures.push("validated HTTPS redirect destination");
    }
  }
  return [...new Set(failures)];
}

async function validateDryRunUrlDestinations(
  values: ReturnType<typeof toOpportunityValues>,
  source: OpportunitySource,
  context: PublicationUrlContext = {}
) {
  const failures: string[] = [];
  const domains = publicationDomains(source, context);
  for (const value of [values.canonicalUrl, values.externalApplicationUrl]) {
    const parsed = parseHttpsUrl(value);
    if (!parsed) continue;
    try {
      let current = parsed;
      let resolved = false;
      for (let hop = 0; hop <= 5; hop += 1) {
        if (!domains.some(domain => hostMatchesDomain(current.hostname, domain)))
          throw new Error("destination outside approved domains");
        const response = await fetch(current.toString(), {
          method: "HEAD",
          redirect: "manual",
          signal: AbortSignal.timeout(5000),
        });
        if (response.status >= 300 && response.status < 400) {
          const location = response.headers.get("location");
          if (!location || hop === 5)
            throw new Error("redirect not safely resolved");
          current = new URL(location, current);
          if (current.protocol !== "https:")
            throw new Error("non-HTTPS redirect");
          continue;
        }
        resolved = true;
        break;
      }
      if (!resolved) throw new Error("destination not validated");
    } catch {
      failures.push("validated HTTPS redirect destination");
    }
  }
  return [...new Set(failures)];
}

export function automaticPublicationFailures(
  values: ReturnType<typeof toOpportunityValues>,
  source: OpportunitySource,
  now: Date,
  context: PublicationUrlContext = {}
) {
  const failures: string[] = [];
  if (!source.autoPublishEnabled) failures.push("source automation disabled");
  if (!source.republishingPermissionEvidence?.trim())
    failures.push("written republishing permission evidence");
  if (!source.isActive || source.reliabilityStatus !== "healthy")
    failures.push("active healthy source");
  if (!values.title.trim() || !values.description.trim())
    failures.push("title and description");
  const canonical = urlMatchesPublicationDomain(
    values.canonicalUrl,
    source,
    context
  );
  const application = urlMatchesPublicationDomain(
    values.externalApplicationUrl,
    source,
    context
  );
  if (!canonical.ok) {
    failures.push(
      canonical.suspicious
        ? "non-authoritative or suspicious canonical domain"
        : "HTTPS canonical URL on an approved domain"
    );
  }
  if (!application.ok) {
    failures.push(
      application.suspicious
        ? "non-authoritative or suspicious application domain"
        : "HTTPS application URL on an approved domain"
    );
  }
  if (
    !hasUkLocationOrRemoteEligibility(
      values.countryCode,
      values.isRemoteEligible,
      values.district
    )
  )
    failures.push("valid UK location or remote eligibility");
  if (
    values.minAge == null ||
    values.maxAge == null ||
    values.minAge > values.maxAge
  )
    failures.push("valid explicit age range");
  if (
    (values.applicationDeadlineAt && values.applicationDeadlineAt <= now) ||
    (values.expiresAt && values.expiresAt <= now) ||
    (!values.applicationDeadlineAt && !values.expiresAt)
  )
    failures.push("future deadline or expiry");
  if (values.classificationNeedsReview) failures.push("classification review");
  return failures;
}

function materiallyChanged(
  existing: Record<string, unknown>,
  values: ReturnType<typeof toOpportunityValues>
) {
  const fields = [
    "title",
    "description",
    "summary",
    "type",
    "category",
    "route",
    "location",
    "district",
    "townCity",
    "region",
    "countryCode",
    "workplaceLatitude",
    "workplaceLongitude",
    "deliveryMethod",
    "isRemoteEligible",
    "minAge",
    "maxAge",
    "educationRequirements",
    "qualificationRequirements",
    "requiredSkills",
    "salaryMin",
    "salaryMax",
    "compensationText",
    "applicationOpensAt",
    "applicationDeadlineAt",
    "startDateAt",
    "expiresAt",
    "externalApplicationUrl",
    "applicationInstructions",
    "canonicalUrl",
    "classificationNeedsReview",
  ] as const;
  return fields.some(field => {
    const before = existing[field];
    const after = values[field];
    if (before instanceof Date && after instanceof Date)
      return before.getTime() !== after.getTime();
    return JSON.stringify(before) !== JSON.stringify(after);
  });
}

/**
 * Synchronise one configured source. Imported records are always unpublished
 * drafts; a successful full traversal is required before missing records are
 * closed, preventing partial provider outages from removing listings.
 */
export async function syncOpportunitySource(
  source: OpportunitySource,
  connectorId: string,
  options: {
    maxPages?: number;
    pageSize?: number;
    initiatedBy?: string | null;
    correlationId?: string;
  } = {}
): Promise<SyncResult> {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const startedAt = new Date();
  const correlationId = options.correlationId ?? crypto.randomUUID();
  let run: { id: string } | undefined;
  try {
    [run] = await db
      .insert(opportunitySyncRuns)
      .values({
        sourceId: source.id,
        initiatedBy: options.initiatedBy ?? null,
        correlationId,
        status: "running",
        startedAt,
      })
      .returning({ id: opportunitySyncRuns.id });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const completedAt = new Date();
    return {
      sourceId: source.id,
      sourceName: source.name,
      startedAt,
      completedAt,
      status: "skipped",
      fetchedCount: 0,
      insertedCount: 0,
      updatedCount: 0,
      skippedCount: 0,
      closedCount: 0,
      pagesFetched: 0,
      errorCount: 0,
      errors: [],
      warnings: [{ message: "A sync for this source is already running." }],
      safetyDecision: "not_applicable",
      safetyReason: "concurrent_sync",
    } satisfies SyncResult;
  }
  if (!run) throw new Error("Sync run was not created");
  const runId = run.id;
  const errors: SyncResult["errors"] = [];
  const warnings: SyncResult["warnings"] = [];
  const seenRecordIds = new Set<string>();
  let fetchedCount = 0;
  let insertedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;
  let closedCount = 0;
  let cursor: string | null | undefined = null;
  let pages = 0;
  let completeTraversal = false;
  const stagedItems: CanonicalOpportunity[] = [];

  try {
    const connector = createConnector(
      connectorId,
      resolveConnectorConfig(
        connectorId,
        (source.connectorConfig ?? {}) as Record<string, string>
      )
    );
    if (!connector) {
      throw new Error(`No connector registered for source ${source.id}`);
    }

    const maxPages = options.maxPages ?? DEFAULT_MAX_PAGES;
    const pageSize = options.pageSize ?? DEFAULT_PAGE_SIZE;
    const syncOptions: SyncOptions = {
      sourceId: source.id,
      pageSize,
      maxPages,
    };

    while (pages < maxPages) {
      const page = await connector.fetchOpportunities({
        ...syncOptions,
        cursor,
      });
      pages += 1;
      fetchedCount += page.items.length;

      for (const item of page.items) {
        if (seenRecordIds.has(item.sourceRecordId)) {
          skippedCount += 1;
          continue;
        }
        seenRecordIds.add(item.sourceRecordId);
        if (
          !item.title.trim() ||
          !item.description.trim() ||
          !item.canonicalUrl
        ) {
          errors.push({
            sourceRecordId: item.sourceRecordId,
            message: "Connector returned an incomplete opportunity record.",
            fatal: true,
          });
          continue;
        }
        stagedItems.push(item);
      }

      if (!page.hasMore || !page.nextCursor) {
        cursor = null;
        completeTraversal = true;
        break;
      }
      cursor = page.nextCursor;
    }

    if (pages >= maxPages && cursor) {
      throw new Error(`Sync exceeded maximum page limit (${maxPages})`);
    }
    if (!completeTraversal)
      throw new Error("Source traversal did not complete safely");
    if (errors.some(error => error.fatal)) {
      throw new Error(
        "Feed validation failed; no opportunity changes were applied."
      );
    }

    const [baseline] = await db
      .select({ fetchedCount: opportunitySyncRuns.fetchedCount })
      .from(opportunitySyncRuns)
      .where(
        and(
          eq(opportunitySyncRuns.sourceId, source.id),
          eq(opportunitySyncRuns.status, "success")
        )
      )
      .orderBy(desc(opportunitySyncRuns.completedAt))
      .limit(1);
    const minimumCount = source.minimumFeedCount ?? 0;
    const retention = source.minimumRetentionPercent ?? 0;
    const previousCount = baseline?.fetchedCount ?? 0;
    const suspiciousReduction =
      previousCount > 0 &&
      retention > 0 &&
      fetchedCount < Math.ceil((previousCount * retention) / 100);
    const emptyRejected = fetchedCount === 0 && !source.legitimateEmptyAllowed;
    if (fetchedCount < minimumCount || suspiciousReduction || emptyRejected) {
      const safetyReason = emptyRejected
        ? "Feed returned zero records and legitimate empty feeds are not enabled."
        : suspiciousReduction
          ? `Feed count ${fetchedCount} is below the configured ${retention}% retention threshold of baseline ${previousCount}.`
          : `Feed count ${fetchedCount} is below the configured minimum of ${minimumCount}.`;
      warnings.push({ message: safetyReason });
      await finalizeSyncRun(db, runId, {
        status: "rejected_for_safety",
        completedAt: new Date(),
        fetchedCount,
        insertedCount,
        updatedCount,
        skippedCount,
        closedCount,
        errorCount: errors.length,
        pagesFetched: pages,
        warnings,
        errors,
        safetyDecision: "blocked",
        safetyReason,
      });
      await db
        .update(opportunitySources)
        .set({
          lastFailedSync: new Date(),
          reliabilityStatus: "degraded",
          updatedAt: new Date(),
        })
        .where(eq(opportunitySources.id, source.id));
      return {
        sourceId: source.id,
        sourceName: source.name,
        startedAt,
        completedAt: new Date(),
        status: "rejected_for_safety" as const,
        runId,
        correlationId,
        fetchedCount,
        insertedCount,
        updatedCount,
        skippedCount,
        closedCount,
        pagesFetched: pages,
        errorCount: errors.length,
        errors,
        warnings,
        safetyDecision: "blocked" as const,
        safetyReason,
      };
    }

    const now = new Date();
    const existingRows = await db
      .select()
      .from(opportunities)
      .where(eq(opportunities.sourceId, source.id));
    const existingByRecordId = new Map(
      existingRows.map(existing => [existing.sourceRecordId, existing])
    );
    const publicationFailuresByRecordId = new Map<string, string[]>();
    for (const item of stagedItems) {
      const values = toOpportunityValues(source.id, item, now);
      const failures = automaticPublicationFailures(values, source, now, {
        organisationWebsite: item.organisationWebsite,
      });
      publicationFailuresByRecordId.set(
        item.sourceRecordId,
        failures.length === 0
          ? [
              ...failures,
              ...(await validatePublicationUrlDestinations(values, source, {
                organisationWebsite: item.organisationWebsite,
              })),
            ]
          : failures
      );
    }
    await db.transaction(async tx => {
      const existingIds = existingRows.map(existing => existing.id);
      const reviewedIds = new Set(
        (await tx.select({ id: listingSubmissions.opportunityId })
          .from(listingSubmissions)
          .where(eq(listingSubmissions.sourceId, source.id))).map(row => row.id)
      );
      const existingLinks = existingIds.length
        ? await tx
            .select({
              opportunityId: opportunityOrganisations.opportunityId,
              organisationId: opportunityOrganisations.organisationId,
            })
            .from(opportunityOrganisations)
            .where(inArray(opportunityOrganisations.opportunityId, existingIds))
        : [];
      const linkByOpportunityId = new Map(
        existingLinks.map(link => [link.opportunityId, link.organisationId])
      );
      const organisationCache = new Map<
        string,
        (typeof organisations)["$inferSelect"]
      >();
      const existingOrganisations = await tx.select().from(organisations);
      for (const organisation of existingOrganisations)
        organisationCache.set(organisation.name.toLowerCase(), organisation);
      const newOrganisationValues = Array.from(
        new Map(
          stagedItems
            .filter(item => item.organisationName)
            .map(item => [
              item.organisationName!.toLowerCase(),
              {
                name: item.organisationName!,
                website: item.organisationWebsite ?? null,
                type: "employer" as const,
              },
            ])
        ).values()
      ).filter(value => !organisationCache.has(value.name.toLowerCase()));
      if (newOrganisationValues.length) {
        const createdOrganisations = await tx
          .insert(organisations)
          .values(newOrganisationValues)
          .returning();
        for (const organisation of createdOrganisations)
          organisationCache.set(organisation.name.toLowerCase(), organisation);
      }

      for (const item of stagedItems) {
        const existing = existingByRecordId.get(item.sourceRecordId);
        // Matching a partner reference cannot substitute for a publication decision.
        if (existing && reviewedIds.has(existing.id)) {
          skippedCount += 1;
          continue;
        }
        const [currentSuppression] = existing
          ? await tx
              .select({
                takedownSuppressedAt: opportunities.takedownSuppressedAt,
              })
              .from(opportunities)
              .where(eq(opportunities.id, existing.id))
              .for("update")
              .limit(1)
          : [];
        // Takedown suppression is durable across source updates: do not refresh
        // listing content, reset its state, or evaluate automatic publication.
        if (currentSuppression?.takedownSuppressedAt) {
          skippedCount += 1;
          continue;
        }
        const values = toOpportunityValues(source.id, item, now);
        const existingLinkId = existing
          ? linkByOpportunityId.get(existing.id)
          : undefined;
        const existingOrganisation = existingLinkId
          ? (existingOrganisations.find(item => item.id === existingLinkId) ??
            null)
          : null;
        let organisation = item.organisationName
          ? (organisationCache.get(item.organisationName.toLowerCase()) ?? null)
          : null;
        const employerChanged = Boolean(
          existing &&
            organisation &&
            (existingLinkId !== organisation.id ||
              existingOrganisation?.name !== organisation.name ||
              (item.organisationWebsite ?? null) !==
                (existingOrganisation?.website ?? null))
        );
        const materialChange = Boolean(
          existing && (materiallyChanged(existing, values) || employerChanged)
        );
        let opportunityId: string;
        if (!existing) {
          const [created] = await tx
            .insert(opportunities)
            .values(values)
            .returning({ id: opportunities.id });
          opportunityId = created.id;
          if (created && organisation)
            await tx.insert(opportunityOrganisations).values({
              opportunityId: created.id,
              organisationId: organisation.id,
              role: "employer",
            });
          insertedCount += 1;
        } else {
          const preservedPublicationState = {
            status: existing.status,
            isPublished: existing.isPublished,
            verifiedBy: existing.verifiedBy,
            verifiedAt: existing.verifiedAt,
            verificationEvidence: existing.verificationEvidence,
            autoPublishedAt: existing.autoPublishedAt,
            nextReviewAt: existing.nextReviewAt,
            publishedAt: existing.publishedAt,
          };
          await tx
            .update(opportunities)
            .set({
              ...values,
              ...preservedPublicationState,
              ...(materialChange ||
              ["closed", "paused"].includes(existing.status)
                ? {
                    status: "pending_review" as const,
                    isPublished: false,
                    verifiedBy: null,
                    verifiedAt: null,
                    verificationEvidence: null,
                    autoPublishedAt: null,
                    nextReviewAt: null,
                  }
                : {}),
            })
            .where(eq(opportunities.id, existing.id));
          if (organisation && existingLinkId !== organisation.id) {
            await tx
              .delete(opportunityOrganisations)
              .where(eq(opportunityOrganisations.opportunityId, existing.id));
            await tx.insert(opportunityOrganisations).values({
              opportunityId: existing.id,
              organisationId: organisation.id,
              role: "employer",
            });
          }
          if (employerChanged)
            await invalidateOpportunityVerification(
              tx,
              existing,
              null,
              "Employer identity or website changed in source feed.",
              ["organisationId"]
            );
          updatedCount += 1;
          opportunityId = existing.id;
        }

        const shouldEvaluateAutomaticPublication =
          !existing || materialChange || existing.status !== "published";
        if (shouldEvaluateAutomaticPublication) {
          const failures = publicationFailuresByRecordId.get(
            item.sourceRecordId
          ) ?? ["publication safety evaluation"];
          if (failures.length === 0) {
            const reviewAt = new Date(
              now.getTime() + source.autoPublishReviewDays * 24 * 60 * 60 * 1000
            );
            const [published] = await tx
              .update(opportunities)
              .set({
                status: "published",
                isPublished: true,
                autoPublishedAt: now,
                publishedAt: now,
                verifiedAt: now,
                verificationEvidence:
                  "Automatically published by the deterministic source gate; source permission, URL, eligibility, location, deadline and freshness checks passed.",
                nextReviewAt: reviewAt,
                updatedAt: now,
              })
              .where(eq(opportunities.id, opportunityId))
              .returning();
            await recordVerificationEvent(
              tx,
              published,
              null,
              "published",
              "Automatically published after deterministic source safety gates passed."
            );
          }
        } else if (
          existing &&
          existing.autoPublishedAt &&
          existing.nextReviewAt &&
          existing.nextReviewAt <= now
        ) {
          const failures = publicationFailuresByRecordId.get(
            item.sourceRecordId
          ) ?? ["publication safety evaluation"];
          if (failures.length === 0) {
            await tx
              .update(opportunities)
              .set({
                verifiedAt: now,
                verificationEvidence:
                  "Automatic review renewed after a complete successful source synchronisation and current deterministic safety gates passed.",
                nextReviewAt: new Date(
                  now.getTime() +
                    source.autoPublishReviewDays * 24 * 60 * 60 * 1000
                ),
                updatedAt: now,
              })
              .where(eq(opportunities.id, opportunityId));
          } else {
            await tx
              .update(opportunities)
              .set({
                status: "pending_review",
                isPublished: false,
                verifiedBy: null,
                verifiedAt: null,
                verificationEvidence: null,
                autoPublishedAt: null,
                nextReviewAt: null,
                updatedAt: now,
              })
              .where(eq(opportunities.id, opportunityId));
          }
        }
      }

      if (seenRecordIds.size > 0 || source.legitimateEmptyAllowed) {
        const closed = await tx
          .update(opportunities)
          .set({
            status: "closed",
            isPublished: false,
            verifiedBy: null,
            verifiedAt: null,
            verificationEvidence: null,
            nextReviewAt: null,
            updatedAt: now,
          })
          .where(
            and(
              eq(opportunities.sourceId, source.id),
              seenRecordIds.size > 0
                ? notInArray(opportunities.sourceRecordId, [...seenRecordIds])
                : undefined
            )
          )
          .returning();
        closedCount = closed.length;
      }
      await tx
        .update(opportunitySources)
        .set({
          lastSuccessfulSync: now,
          reliabilityStatus: "healthy",
          updatedAt: now,
        })
        .where(eq(opportunitySources.id, source.id));
    });

    const completedAt = new Date();
    await finalizeSyncRun(db, runId, {
      status: errors.length ? "partial" : "success",
      completedAt,
      fetchedCount,
      insertedCount,
      updatedCount,
      skippedCount,
      closedCount,
      errorCount: errors.length,
      pagesFetched: pages,
      warnings,
      errors,
      safetyDecision: "allowed",
    });
    return {
      sourceId: source.id,
      sourceName: source.name,
      startedAt,
      completedAt,
      status: errors.length ? "partial" : "success",
      runId,
      correlationId,
      fetchedCount,
      insertedCount,
      updatedCount,
      skippedCount,
      closedCount,
      pagesFetched: pages,
      errorCount: errors.length,
      errors,
      warnings,
      safetyDecision: "allowed" as const,
    };
  } catch (error) {
    const message = redactDiagnostic(error);
    errors.push({ message, fatal: true });
    await finalizeSyncRun(db, runId, {
      status: "failed",
      completedAt: new Date(),
      fetchedCount,
      insertedCount,
      updatedCount,
      skippedCount,
      closedCount,
      errorCount: errors.length,
      pagesFetched: pages,
      warnings,
      errors,
      safetyDecision: "blocked",
      safetyReason: message,
    });
    await db
      .update(opportunitySources)
      .set({
        lastFailedSync: new Date(),
        reliabilityStatus: "degraded",
        updatedAt: new Date(),
      })
      .where(eq(opportunitySources.id, source.id));
    return {
      sourceId: source.id,
      sourceName: source.name,
      startedAt,
      completedAt: new Date(),
      status: "failed",
      runId,
      correlationId,
      fetchedCount,
      insertedCount,
      updatedCount,
      skippedCount,
      closedCount,
      pagesFetched: pages,
      errorCount: errors.length,
      errors,
      warnings,
      safetyDecision: "blocked" as const,
      safetyReason: message,
    };
  }
}

export async function syncActiveOpportunitySources(options?: {
  sourceId?: string;
  maxPages?: number;
  pageSize?: number;
  initiatedBy?: string | null;
  correlationId?: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const sources = await db
    .select()
    .from(opportunitySources)
    .where(eq(opportunitySources.isActive, true));
  const selected = options?.sourceId
    ? sources.filter(source => source.id === options.sourceId)
    : sources;
  if (options?.sourceId && selected.length === 0)
    throw new Error("Active opportunity source not found");

  const results = [];
  for (const source of selected) {
    const [activeRun] = await db
      .select({
        id: opportunitySyncRuns.id,
        startedAt: opportunitySyncRuns.startedAt,
      })
      .from(opportunitySyncRuns)
      .where(
        and(
          eq(opportunitySyncRuns.sourceId, source.id),
          eq(opportunitySyncRuns.status, "running"),
          gt(
            opportunitySyncRuns.startedAt,
            new Date(Date.now() - 15 * 60 * 1000)
          )
        )
      )
      .orderBy(desc(opportunitySyncRuns.startedAt))
      .limit(1);
    if (activeRun) {
      results.push({
        sourceId: source.id,
        sourceName: source.name,
        status: "skipped" as const,
        startedAt: new Date(),
        completedAt: new Date(),
        fetchedCount: 0,
        insertedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        closedCount: 0,
        pagesFetched: 0,
        errorCount: 0,
        errors: [],
        warnings: [{ message: `Sync already running (${activeRun.id}).` }],
        safetyDecision: "not_applicable" as const,
        safetyReason: "concurrent_sync",
      });
      continue;
    }
    const manualSkipReason = getManualSyncSkipReason(source);
    if (manualSkipReason) {
      const startedAt = new Date();
      const correlationId = crypto.randomUUID();
      const [run] = await db
        .insert(opportunitySyncRuns)
        .values({
          sourceId: source.id,
          initiatedBy: options?.initiatedBy ?? null,
          correlationId,
          status: "skipped",
          startedAt,
          completedAt: startedAt,
          safetyDecision: "not_applicable",
          safetyReason: manualSkipReason,
        })
        .returning({ id: opportunitySyncRuns.id });
      results.push({
        sourceId: source.id,
        sourceName: source.name,
        status: "skipped" as const,
        runId: run.id,
        correlationId,
        startedAt,
        completedAt: startedAt,
        fetchedCount: 0,
        insertedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        closedCount: 0,
        pagesFetched: 0,
        errorCount: 0,
        errors: [],
        warnings: [],
        safetyDecision: "not_applicable" as const,
        safetyReason: manualSkipReason,
      });
      continue;
    }
    results.push(
      await syncOpportunitySource(source, source.connectorId!, options)
    );
  }
  return results;
}

/** Fetch a source and evaluate every deterministic publication gate without creating
 * opportunities, organisations, sync runs, audit rows, or verification history. */
export async function dryRunOpportunitySource(
  source: OpportunitySource,
  options: { maxPages?: number; pageSize?: number } = {}
) {
  if (source.manualOnly || source.type === "manual" || !source.connectorId)
    throw new Error("Manual-only sources cannot be fetched by dry-run.");
  if (!["ashby", "greenhouse", "lever"].includes(source.connectorId))
    throw new Error(
      "Dry-run supports Ashby, Greenhouse, or Lever only; Workopia remains manual-only and GOV.UK is not supported."
    );
  const connector = createConnector(
    source.connectorId,
    resolveConnectorConfig(
      source.connectorId,
      (source.connectorConfig ?? {}) as Record<string, string>
    )
  );
  if (!connector)
    throw new Error(`No connector registered for source ${source.id}`);
  const records: CanonicalOpportunity[] = [];
  let cursor: string | null | undefined = null;
  let pagesFetched = 0;
  let hasMorePages = false;
  const maxPages = Math.max(
    1,
    Math.min(options.maxPages ?? DRY_RUN_MAX_PAGES, DRY_RUN_MAX_PAGES)
  );
  const pageSize = Math.max(
    1,
    Math.min(options.pageSize ?? DRY_RUN_MAX_PAGE_SIZE, DRY_RUN_MAX_PAGE_SIZE)
  );
  while (pagesFetched < maxPages) {
    const page = await connector.fetchOpportunities({
      cursor,
      pageSize,
      maxResponseBytes: DRY_RUN_MAX_RESPONSE_BYTES,
    });
    if (!Array.isArray(page.items) || records.length + page.items.length > DRY_RUN_MAX_RECORDS)
      throw new Error(`Dry-run record limit exceeded (${DRY_RUN_MAX_RECORDS}).`);
    const pageBytes = Buffer.byteLength(JSON.stringify(page.items), "utf8");
    if (pageBytes > DRY_RUN_MAX_RECORD_BYTES)
      throw new Error(`Dry-run page response limit exceeded (${DRY_RUN_MAX_RECORD_BYTES} bytes).`);
    records.push(...page.items);
    pagesFetched += 1;
    hasMorePages = Boolean(page.hasMore && page.nextCursor);
    if (!hasMorePages) break;
    cursor = page.nextCursor;
  }
  const sourceBlockers = [
    ...(!source.isActive
      ? ["source inactive; activation is a separate admin action"]
      : []),
    ...(source.reliabilityStatus !== "healthy"
      ? ["source health is not healthy"]
      : []),
    ...(!source.autoPublishEnabled
      ? ["automatic publication disabled (default-off)"]
      : []),
    ...(!source.rightsHolderName?.trim() ||
    !source.permissionEvidenceReference?.trim() ||
    !source.permissionGrantedAt ||
    !source.republishingPermissionEvidence?.trim()
      ? ["complete rights-holder permission evidence and grant date missing"]
      : []),
  ];
  const checked: Array<{ sourceRecordId: string; title: string; wouldPublish: boolean; rejectionReasons: string[] }> = [];
  for (let start = 0; start < records.length; start += DRY_RUN_CHECK_CONCURRENCY) {
    const batch = records.slice(start, start + DRY_RUN_CHECK_CONCURRENCY);
    checked.push(...await Promise.all(batch.map(async item => {
      const values = toOpportunityValues(source.id, item, new Date());
      const context = {
        organisationWebsite: item.organisationWebsite,
      };
      const allReasons = [
        ...automaticPublicationFailures(values, source, new Date(), context),
        ...await validateDryRunUrlDestinations(values, source, context),
      ];
      const reasons = allReasons.filter(
        reason => !DRY_RUN_SOURCE_GATE_REASONS.has(reason)
      );
      const uniqueReasons = [...new Set(reasons)];
      return {
        sourceRecordId: item.sourceRecordId,
        title: item.title,
        wouldPublish: uniqueReasons.length === 0 && sourceBlockers.length === 0,
        rejectionReasons: uniqueReasons,
      };
    })));
  }
  const eligibleIfSourceGatesClearedCount = checked.filter(
    item => item.rejectionReasons.length === 0
  ).length;
  return {
    sourceId: source.id,
    complete: !hasMorePages,
    fetchedCount: records.length,
    pagesFetched,
    eligibleIfSourceGatesClearedCount,
    wouldPublishCount:
      sourceBlockers.length === 0 ? eligibleIfSourceGatesClearedCount : 0,
    sourceBlockers,
    records: checked,
  };
}
