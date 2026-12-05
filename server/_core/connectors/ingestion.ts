import { and, desc, eq, gt, inArray, notInArray } from "drizzle-orm";
import {
  opportunities,
  opportunityOrganisations,
  opportunitySources,
  opportunitySyncRuns,
  organisations,
  type Opportunity,
  type OpportunitySource,
} from "../../../drizzle/schema";
import type { CanonicalOpportunity, SyncResult, SyncOptions } from "./base";
import { createConnector, resolveConnectorConfig } from "./registry";
import { getDb } from "../../db";
import {
  changedMaterialOpportunityFields,
  invalidateOpportunityVerification,
  recordVerificationEvent,
} from "../../db/opportunities";

const DEFAULT_MAX_PAGES = 100;
const DEFAULT_PAGE_SIZE = 50;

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

function validHttpUrl(value: string | null | undefined) {
  try {
    const url = new URL(value ?? "");
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function automaticPublicationFailures(
  values: ReturnType<typeof toOpportunityValues>,
  source: OpportunitySource,
  now: Date
) {
  const failures: string[] = [];
  if (!source.autoPublishEnabled) failures.push("source automation disabled");
  if (!source.republishingPermissionEvidence?.trim())
    failures.push("written republishing permission evidence");
  if (!source.isActive || source.reliabilityStatus !== "healthy")
    failures.push("active healthy source");
  if (!values.title.trim() || !values.description.trim())
    failures.push("title and description");
  if (!validHttpUrl(values.canonicalUrl)) failures.push("canonical URL");
  if (!validHttpUrl(values.externalApplicationUrl))
    failures.push("external application URL");
  if (
    (!values.district || !WARWICKSHIRE_DISTRICTS.has(values.district)) &&
    !values.isRemoteEligible
  )
    failures.push("Warwickshire district or remote eligibility");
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
    await db.transaction(async tx => {
      const existingIds = existingRows.map(existing => existing.id);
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
        const values = toOpportunityValues(source.id, item, now);
        const existing = existingByRecordId.get(item.sourceRecordId);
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
          await tx
            .update(opportunities)
            .set({
              ...values,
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
          const failures = automaticPublicationFailures(values, source, now);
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
