import { and, desc, eq, ilike, notInArray } from "drizzle-orm";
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
} from "../../db/opportunities";

const DEFAULT_MAX_PAGES = 100;
const DEFAULT_PAGE_SIZE = 50;

export function getManualSyncSkipReason(source: Pick<OpportunitySource, "manualOnly" | "type" | "connectorId">) {
  if (source.manualOnly || source.type === "manual") return "manual_source" as const;
  if (!source.connectorId) return "manual_only_no_connector" as const;
  return null;
}

function redactDiagnostic(value: unknown) {
  const message = value instanceof Error ? value.message : String(value);
  return message
    .replace(/postgres(?:ql)?:\/\/[^\s"'<>]+/gi, "[redacted database URL]")
    .replace(/(password|secret|token|key)([=:])\s*[^\s,;]+/gi, "$1$2[redacted]")
    .replace(/[\r\n\t]+/g, " ")
    .slice(0, 500);
}

async function finalizeSyncRun(
  db: any,
  runId: string,
  result: {
    status: "success" | "partial" | "failed" | "rejected_for_safety" | "skipped";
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
  const [run] = await db
    .insert(opportunitySyncRuns)
    .values({
      sourceId: source.id,
      initiatedBy: options.initiatedBy ?? null,
      correlationId,
      status: "running",
      startedAt,
    })
    .returning({ id: opportunitySyncRuns.id });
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

      await db.transaction(async tx => {
        for (const item of page.items) {
          if (seenRecordIds.has(item.sourceRecordId)) {
            skippedCount += 1;
            continue;
          }
          seenRecordIds.add(item.sourceRecordId);
          const values = toOpportunityValues(source.id, item, new Date());
          const [existing] = await tx
            .select()
            .from(opportunities)
            .where(
              and(
                eq(opportunities.sourceId, source.id),
                eq(opportunities.sourceRecordId, item.sourceRecordId)
              )
            )
            .limit(1);
          const [existingOrganisationLink] = existing
            ? await tx
                .select({ organisationId: opportunityOrganisations.organisationId })
                .from(opportunityOrganisations)
                .where(eq(opportunityOrganisations.opportunityId, existing.id))
                .limit(1)
            : [];
          const [matchedOrganisation] = item.organisationName
            ? await tx
                .select()
                .from(organisations)
                .where(ilike(organisations.name, item.organisationName))
                .limit(1)
            : [];
          const inserted = await tx
            .insert(opportunities)
            .values(values)
            .onConflictDoNothing({
              target: [opportunities.sourceId, opportunities.sourceRecordId],
            })
            .returning({ id: opportunities.id });
          if (inserted.length === 1) {
            if (item.organisationName) {
              const [organisation] = await tx
                .select()
                .from(organisations)
                .where(ilike(organisations.name, item.organisationName))
                .limit(1);
              const [createdOrganisation] = organisation
                ? [organisation]
                : await tx
                    .insert(organisations)
                    .values({
                      name: item.organisationName,
                      website: item.organisationWebsite ?? null,
                      type: "employer",
                    })
                    .returning();
              await tx.insert(opportunityOrganisations).values({
                opportunityId: inserted[0].id,
                organisationId: createdOrganisation.id,
                role: "employer",
              });
            }
            insertedCount += 1;
            continue;
          }
          await tx
            .update(opportunities)
            .set({
              title: values.title,
              description: values.description,
              summary: values.summary,
              type: values.type,
              category: values.category,
              route: values.route,
              location: values.location,
              district: values.district,
              deliveryMethod: values.deliveryMethod,
              isRemoteEligible: values.isRemoteEligible,
              minAge: values.minAge,
              maxAge: values.maxAge,
              educationRequirements: values.educationRequirements,
              qualificationRequirements: values.qualificationRequirements,
              requiredSkills: values.requiredSkills,
              salaryMin: values.salaryMin,
              salaryMax: values.salaryMax,
              compensationText: values.compensationText,
              applicationOpensAt: values.applicationOpensAt,
              applicationDeadlineAt: values.applicationDeadlineAt,
              startDateAt: values.startDateAt,
              expiresAt: values.expiresAt,
              externalApplicationUrl: values.externalApplicationUrl,
              applicationInstructions: values.applicationInstructions,
              canonicalUrl: values.canonicalUrl,
              updatedAt: values.updatedAt,
              ...(existing && (
                materiallyChanged(existing, values) ||
                Boolean(matchedOrganisation) &&
                  existingOrganisationLink?.organisationId !== matchedOrganisation?.id
              )
                ? {
                    status: "pending_review" as const,
                    isPublished: false,
                    verifiedBy: null,
                    verifiedAt: null,
                    verificationEvidence: null,
                    nextReviewAt: null,
                  }
                : {}),
              ...(existing && ["closed", "paused"].includes(existing.status)
                ? {
                    status: "pending_review" as const,
                    isPublished: false,
                  }
                : {}),
            })
            .where(
              and(
                eq(opportunities.sourceId, source.id),
                eq(opportunities.sourceRecordId, item.sourceRecordId)
              )
            );
          updatedCount += 1;
          if (existing && item.organisationName) {
            if (matchedOrganisation) {
              await tx
                .delete(opportunityOrganisations)
                .where(eq(opportunityOrganisations.opportunityId, existing.id));
              await tx.insert(opportunityOrganisations).values({
                opportunityId: existing.id,
                organisationId: matchedOrganisation.id,
                role: "employer",
              });
            }
            if (
              matchedOrganisation &&
              existingOrganisationLink?.organisationId !== matchedOrganisation.id
            ) {
              const fields = ["organisationId"];
              await invalidateOpportunityVerification(
                tx,
                existing,
                null,
                "Employer identity changed in source feed.",
                fields
              );
            }
          }
        }
      });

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
    if (!completeTraversal) throw new Error("Source traversal did not complete safely");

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
    await db.transaction(async tx => {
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
