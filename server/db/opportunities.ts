import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  gt,
  ilike,
  inArray,
  isNull,
  isNotNull,
  lte,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import {
  adminAuditLogs,
  opportunities,
  opportunitySyncRuns,
  opportunityVerificationHistory,
  opportunityOrganisations,
  opportunitySources,
  listingSubmissions,
  organisations,
  savedOpportunities,
  type InsertOpportunity,
  type InsertOpportunitySource,
  type InsertOrganisation,
  type Opportunity,
  type OpportunitySource,
  type Organisation,
} from "../../drizzle/schema";
import { getDb } from "./index";
import { permittedLinks } from "../_core/intakeSource";
import { validateConnectorSourceConfig } from "../_core/connectors/registry";
import { hasUkLocationOrRemoteEligibility } from "@shared/location-eligibility";
import { isRealOnboardingDistrict } from "@shared/onboarding";

const WARWICKSHIRE_DISTRICTS = [
  "North Warwickshire",
  "Nuneaton & Bedworth",
  "Rugby",
  "Warwick",
  "Stratford-on-Avon",
] as const;

export const OPPORTUNITY_ROUTES = [
  "Apprenticeship",
  "University",
  "T Level",
  "Work experience",
  "Employment",
  "Skills & support",
] as const;

export const OPPORTUNITY_CATEGORIES = [
  "Apprenticeship",
  "Work experience",
  "Course",
  "Entry-level job",
  "Event",
  "Support",
] as const;

export type OpportunityListFilters = {
  search?: string;
  district?: string;
  area?: "near_me" | "west_midlands" | "uk" | "remote";
  homeDistrict?: string;
  travelDistancePreference?: "nearby" | "regional" | "anywhere" | null;
  happyToRelocate?: boolean;
  type?: Opportunity["type"];
  category?: string;
  routes?: string[];
  minAge?: number;
  maxAge?: number;
  route?: string;
  deliveryMethod?: string;
  remoteEligible?: boolean;
  closingBefore?: Date;
  page?: number;
  pageSize?: number;
  sort?: "closing_soonest" | "newest" | "title" | "travel";
};

export class PublicationValidationError extends Error {}

export function activePublishedConditions(now = new Date()) {
  return and(
    eq(opportunities.status, "published"),
    eq(opportunities.isPublished, true),
    or(isNull(opportunities.expiresAt), gt(opportunities.expiresAt, now)),
    or(
      isNull(opportunities.applicationDeadlineAt),
      gte(opportunities.applicationDeadlineAt, now)
    ),
    sql`${opportunities.sourceId} IS NOT NULL`,
    sql`${opportunities.canonicalUrl} IS NOT NULL`,
    or(
      isNotNull(opportunities.verifiedBy),
      isNotNull(opportunities.autoPublishedAt)
    ),
    sql`${opportunities.verifiedAt} IS NOT NULL`,
    sql`${opportunities.verificationEvidence} IS NOT NULL`,
    and(
      isNotNull(opportunities.nextReviewAt),
      gte(opportunities.nextReviewAt, now)
    )
  );
}

/** Public summary for landing surfaces; only currently publishable rows count. */
export async function getPublicCatalogueSummary(now = new Date()) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const where = and(activePublishedConditions(now), sourceActiveCondition());
  const [totals, soonest] = await Promise.all([
    db
      .select({ total: count() })
      .from(opportunities)
      .leftJoin(
        opportunitySources,
        eq(opportunitySources.id, opportunities.sourceId)
      )
      .where(where),
    db
      .select({
        id: opportunities.id,
        title: opportunities.title,
        organisationName: organisations.name,
        location: opportunities.location,
        district: opportunities.district,
        townCity: opportunities.townCity,
        region: opportunities.region,
        countryCode: opportunities.countryCode,
        isRemoteEligible: opportunities.isRemoteEligible,
        minAge: opportunities.minAge,
        maxAge: opportunities.maxAge,
        applicationDeadlineAt: opportunities.applicationDeadlineAt,
        canonicalUrl: opportunities.canonicalUrl,
        externalApplicationUrl: opportunities.externalApplicationUrl,
        verifiedAt: opportunities.verifiedAt,
        sourceName: opportunitySources.name,
        sourceOfficialUrl: opportunitySources.officialUrl,
        sourceLastChecked: opportunitySources.lastSuccessfulSync,
      })
      .from(opportunities)
      .leftJoin(
        opportunityOrganisations,
        eq(opportunityOrganisations.opportunityId, opportunities.id)
      )
      .leftJoin(
        organisations,
        eq(organisations.id, opportunityOrganisations.organisationId)
      )
      .leftJoin(
        opportunitySources,
        eq(opportunitySources.id, opportunities.sourceId)
      )
      .where(where)
      .orderBy(
        asc(opportunities.applicationDeadlineAt),
        desc(opportunities.publishedAt),
        asc(opportunities.id)
      )
      .limit(5),
  ]);

  return {
    total: Number(totals[0]?.total ?? 0),
    soonest,
    asOf: now.toISOString(),
  };
}

function sourceActiveCondition() {
  return and(
    eq(opportunitySources.isActive, true),
    eq(opportunitySources.reliabilityStatus, "healthy")
  );
}

export function listOrder(
  sort: OpportunityListFilters["sort"],
  homeDistrict?: string,
  travelDistancePreference?: OpportunityListFilters["travelDistancePreference"],
  happyToRelocate?: boolean
) {
  if (sort === "newest")
    return [
      desc(opportunities.publishedAt),
      desc(opportunities.updatedAt),
    ] as const;
  if (sort === "title")
    return [asc(opportunities.title), asc(opportunities.id)] as const;
  if (sort === "travel") {
    const usableHomeDistrict = isRealOnboardingDistrict(homeDistrict)
      ? homeDistrict
      : undefined;
    const regionalPredicate = usableHomeDistrict
      ? sql`(lower(coalesce(${opportunities.region}, '')) LIKE '%west midlands%' OR ${inArray(opportunities.district, WARWICKSHIRE_DISTRICTS)})`
      : sql`false`;
    return [
      sql`CASE
        WHEN ${usableHomeDistrict ? sql`${opportunities.district} = ${usableHomeDistrict}` : sql`false`} AND ${travelDistancePreference !== "regional"} THEN 0
        WHEN (${regionalPredicate}) AND ${travelDistancePreference === "regional"} THEN 0
        WHEN ${usableHomeDistrict ? sql`${opportunities.district} = ${usableHomeDistrict}` : sql`false`} THEN 1
        WHEN (${regionalPredicate}) THEN ${travelDistancePreference === "anywhere" ? 2 : usableHomeDistrict ? 1 : 0}
        WHEN ${opportunities.countryCode} = 'GB' THEN ${travelDistancePreference === "anywhere" ? 1 : usableHomeDistrict ? 2 : 0}
        WHEN ${opportunities.isRemoteEligible} THEN ${happyToRelocate ? 2 : 3}
        ELSE 4
      END`,
      asc(opportunities.title),
      asc(opportunities.id),
    ] as const;
  }
  return [
    asc(opportunities.applicationDeadlineAt),
    desc(opportunities.publishedAt),
    asc(opportunities.id),
  ] as const;
}

function mapOpportunity(row: any) {
  return {
    ...row.opportunities,
    organisationName: row.organisations?.name ?? null,
    organisationWebsite: row.organisations?.website ?? null,
    sourceName: row.opportunity_sources?.name ?? null,
    sourceOfficialUrl: row.opportunity_sources?.officialUrl ?? null,
    sourceActive: row.opportunity_sources?.isActive ?? false,
    sourceReliability: row.opportunity_sources?.reliabilityStatus ?? null,
    sourceLastChecked: row.opportunity_sources?.lastSuccessfulSync ?? null,
  };
}

export async function listPublishedOpportunities(
  filters: OpportunityListFilters = {}
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 20;
  const conditions = [activePublishedConditions(), sourceActiveCondition()];

  if (filters.search) {
    const query = `%${filters.search.trim()}%`;
    conditions.push(
      or(
        ilike(opportunities.title, query),
        ilike(opportunities.description, query),
        sql`array_to_string(${opportunities.requiredSkills}, ' ') ILIKE ${query}`
      ) as any
    );
  }
  if (filters.district)
    conditions.push(eq(opportunities.district, filters.district));
  if (filters.type) conditions.push(eq(opportunities.type, filters.type));
  if (filters.area === "near_me") {
    if (filters.homeDistrict)
      conditions.push(eq(opportunities.district, filters.homeDistrict));
  }
  if (filters.area === "west_midlands")
    conditions.push(
      or(
        sql`lower(coalesce(${opportunities.region}, '')) LIKE '%west midlands%'`,
        inArray(opportunities.district, WARWICKSHIRE_DISTRICTS)
      ) as any
    );
  if (filters.area === "uk")
    conditions.push(
      or(
        eq(opportunities.countryCode, "GB"),
        and(
          isNull(opportunities.countryCode),
          inArray(opportunities.district, WARWICKSHIRE_DISTRICTS)
        )
      ) as any
    );
  if (filters.area === "remote")
    conditions.push(eq(opportunities.isRemoteEligible, true));
  if (filters.category)
    conditions.push(eq(opportunities.category, filters.category));
  if (filters.minAge !== undefined)
    conditions.push(
      or(
        isNull(opportunities.maxAge),
        gte(opportunities.maxAge, filters.minAge)
      ) as any
    );
  if (filters.maxAge !== undefined)
    conditions.push(
      or(
        isNull(opportunities.minAge),
        lte(opportunities.minAge, filters.maxAge)
      ) as any
    );
  if (filters.route) conditions.push(eq(opportunities.route, filters.route));
  if (filters.routes?.length)
    conditions.push(inArray(opportunities.route, filters.routes));
  if (filters.deliveryMethod)
    conditions.push(eq(opportunities.deliveryMethod, filters.deliveryMethod));
  if (filters.remoteEligible !== undefined)
    conditions.push(eq(opportunities.isRemoteEligible, filters.remoteEligible));
  if (filters.closingBefore)
    conditions.push(
      lte(opportunities.applicationDeadlineAt, filters.closingBefore)
    );

  const where = and(...conditions);
  const [rows, totals] = await Promise.all([
    db
      .select()
      .from(opportunities)
      .leftJoin(
        opportunityOrganisations,
        eq(opportunityOrganisations.opportunityId, opportunities.id)
      )
      .leftJoin(
        organisations,
        eq(organisations.id, opportunityOrganisations.organisationId)
      )
      .leftJoin(
        opportunitySources,
        eq(opportunitySources.id, opportunities.sourceId)
      )
      .where(where)
      .orderBy(
        ...listOrder(
          filters.sort,
          filters.homeDistrict,
          filters.travelDistancePreference,
          filters.happyToRelocate
        )
      )
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db
      .select({ count: count() })
      .from(opportunities)
      .leftJoin(
        opportunitySources,
        eq(opportunitySources.id, opportunities.sourceId)
      )
      .where(where),
  ]).catch(error => {
    const outer = error as { name?: unknown; cause?: unknown } | null;
    const cause = outer?.cause as
      | { name?: unknown; code?: unknown; message?: unknown; stack?: unknown }
      | undefined;
    const message =
      typeof cause?.message === "string"
        ? cause.message
            .replace(
              /postgres(?:ql)?:\/\/[^\s"'<>]+/gi,
              "[redacted database URL]"
            )
            .replace(
              /(password|secret|token|key)([=:])\s*[^\s,;]+/gi,
              "$1$2[redacted]"
            )
            .replace(/[\r\n\t]+/g, " ")
            .slice(0, 240)
        : undefined;
    const causeStack =
      typeof cause?.stack === "string"
        ? cause.stack
            .split(/\r?\n/)
            .slice(1, 5)
            .map(frame => frame.trim().slice(0, 180))
            .join(" | ")
            .slice(0, 600)
        : undefined;
    console.error("[Database] opportunities.list query failed", {
      errorName: typeof outer?.name === "string" ? outer.name : "Error",
      causeName: typeof cause?.name === "string" ? cause.name : undefined,
      code: typeof cause?.code === "string" ? cause.code : undefined,
      message,
      causeStack,
    });
    throw error;
  });

  return {
    items: rows.map(mapOpportunity),
    total: Number(totals[0]?.count ?? 0),
    page,
    pageSize,
  };
}

export async function getPublishedOpportunity(id: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db
    .select()
    .from(opportunities)
    .leftJoin(
      opportunityOrganisations,
      eq(opportunityOrganisations.opportunityId, opportunities.id)
    )
    .leftJoin(
      organisations,
      eq(organisations.id, opportunityOrganisations.organisationId)
    )
    .leftJoin(
      opportunitySources,
      eq(opportunitySources.id, opportunities.sourceId)
    )
    .where(
      and(
        eq(opportunities.id, id),
        activePublishedConditions(),
        sourceActiveCondition()
      )
    )
    .limit(1);
  return rows[0] ? mapOpportunity(rows[0]) : null;
}

export async function getRelatedPublishedOpportunities(id: string) {
  const current = await getPublishedOpportunity(id);
  if (!current) return [];
  const result = await listPublishedOpportunities({
    page: 1,
    pageSize: 4,
    district: current.district ?? undefined,
    type: current.type,
  });
  return result.items.filter(item => item.id !== id).slice(0, 3);
}

export async function listSavedOpportunities(userId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const now = new Date();
  const rows = await db
    .select()
    .from(savedOpportunities)
    .innerJoin(
      opportunities,
      eq(opportunities.id, savedOpportunities.opportunityId)
    )
    .leftJoin(
      opportunitySources,
      eq(opportunitySources.id, opportunities.sourceId)
    )
    .where(eq(savedOpportunities.userId, userId))
    .orderBy(desc(savedOpportunities.savedAt));
  return rows.map(row => {
    const opportunity = row.opportunities;
    const source = row.opportunity_sources;
    const availability =
      opportunity.status !== "published" || !opportunity.isPublished
        ? "unavailable"
        : !source?.isActive
          ? "source_inactive"
          : source.reliabilityStatus !== "healthy"
            ? "source_unavailable"
            : opportunity.expiresAt && opportunity.expiresAt <= now
              ? "expired"
              : opportunity.applicationDeadlineAt &&
                  opportunity.applicationDeadlineAt < now
                ? "deadline_passed"
                : opportunity.nextReviewAt && opportunity.nextReviewAt < now
                  ? "review_overdue"
                  : "available";

    return {
      ...opportunity,
      opportunityId: row.saved_opportunities.opportunityId,
      sourceName: source?.name ?? null,
      savedAt: row.saved_opportunities.savedAt,
      availability,
    };
  });
}

export async function isOpportunitySaved(
  userId: string,
  opportunityId: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db
    .select({ id: savedOpportunities.id })
    .from(savedOpportunities)
    .where(
      and(
        eq(savedOpportunities.userId, userId),
        eq(savedOpportunities.opportunityId, opportunityId)
      )
    )
    .limit(1);
  return rows.length > 0;
}

export async function saveOpportunity(userId: string, opportunityId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const visible = await getPublishedOpportunity(opportunityId);
  if (!visible) return false;
  await db
    .insert(savedOpportunities)
    .values({ userId, opportunityId })
    .onConflictDoNothing({
      target: [savedOpportunities.userId, savedOpportunities.opportunityId],
    });
  return true;
}

export async function unsaveOpportunity(userId: string, opportunityId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  await db
    .delete(savedOpportunities)
    .where(
      and(
        eq(savedOpportunities.userId, userId),
        eq(savedOpportunities.opportunityId, opportunityId)
      )
    );
  return true;
}

export async function listAdminOpportunities(
  filters: {
    status?: Opportunity["status"];
    search?: string;
    page?: number;
    pageSize?: number;
  } = {}
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const conditions = [] as any[];
  if (filters.status) conditions.push(eq(opportunities.status, filters.status));
  if (filters.search)
    conditions.push(
      or(
        ilike(opportunities.title, `%${filters.search}%`),
        ilike(opportunities.description, `%${filters.search}%`)
      )
    );
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 25;
  const rows = await db
    .select()
    .from(opportunities)
    .leftJoin(
      opportunityOrganisations,
      eq(opportunityOrganisations.opportunityId, opportunities.id)
    )
    .leftJoin(
      organisations,
      eq(organisations.id, opportunityOrganisations.organisationId)
    )
    .leftJoin(
      opportunitySources,
      eq(opportunitySources.id, opportunities.sourceId)
    )
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(opportunities.updatedAt), asc(opportunities.id))
    .limit(pageSize)
    .offset((page - 1) * pageSize);
  return rows.map(mapOpportunity);
}

export async function getAdminOpportunity(id: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db
    .select()
    .from(opportunities)
    .leftJoin(
      opportunityOrganisations,
      eq(opportunityOrganisations.opportunityId, opportunities.id)
    )
    .leftJoin(
      organisations,
      eq(organisations.id, opportunityOrganisations.organisationId)
    )
    .leftJoin(
      opportunitySources,
      eq(opportunitySources.id, opportunities.sourceId)
    )
    .where(eq(opportunities.id, id))
    .limit(1);
  return rows[0] ? mapOpportunity(rows[0]) : null;
}

export async function getAdminDashboard() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const now = new Date();
  const grouped = await db
    .select({ status: opportunities.status, count: count() })
    .from(opportunities)
    .groupBy(opportunities.status);
  const counts = Object.fromEntries(
    grouped.map(item => [item.status, Number(item.count)])
  );
  const overdue = await db
    .select({ count: count() })
    .from(opportunities)
    .where(
      and(
        eq(opportunities.status, "published"),
        lt(opportunities.nextReviewAt, now)
      )
    );
  return {
    drafts: counts.draft ?? 0,
    pendingReview: counts.pending_review ?? 0,
    published: counts.published ?? 0,
    paused: counts.paused ?? 0,
    expired: counts.expired ?? 0,
    closed: counts.closed ?? 0,
    overdue: Number(overdue[0]?.count ?? 0),
  };
}

export async function writeAudit(
  tx: any,
  actorUserId: string,
  action: string,
  targetType: string,
  targetId: string | null,
  details: Record<string, unknown> = {}
) {
  await tx
    .insert(adminAuditLogs)
    .values({ actorUserId, action, targetType, targetId, details });
}

const MATERIAL_OPPORTUNITY_FIELDS = [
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
  "sourceId",
  "sourceRecordId",
  "canonicalUrl",
  "classificationNeedsReview",
] as const;

export function changedMaterialOpportunityFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>
) {
  return MATERIAL_OPPORTUNITY_FIELDS.filter(field => {
    const left = before[field];
    const right = after[field];
    if (left instanceof Date && right instanceof Date)
      return left.getTime() !== right.getTime();
    return JSON.stringify(left) !== JSON.stringify(right);
  });
}

export async function recordVerificationEvent(
  tx: any,
  opportunity: Opportunity,
  actorUserId: string | null,
  event:
    | "verified"
    | "published"
    | "invalidated"
    | "paused"
    | "reactivation_requested"
    | "closed",
  reason?: string,
  materialFields: string[] = []
) {
  await tx.insert(opportunityVerificationHistory).values({
    opportunityId: opportunity.id,
    actorUserId,
    event,
    reason: reason?.slice(0, 2000) ?? null,
    evidenceSnapshot: opportunity.verificationEvidence?.slice(0, 10000) ?? null,
    sourceId: opportunity.sourceId,
    canonicalUrl: opportunity.canonicalUrl,
    organisationSnapshot: null,
    materialFields,
  });
}

export async function invalidateOpportunityVerification(
  tx: any,
  opportunity: Opportunity,
  actorUserId: string | null,
  reason: string,
  materialFields: string[] = []
) {
  const [updated] = await tx
    .update(opportunities)
    .set({
      status: "pending_review",
      isPublished: false,
      verifiedBy: null,
      verifiedAt: null,
      verificationEvidence: null,
      nextReviewAt: null,
      updatedAt: new Date(),
    })
    .where(eq(opportunities.id, opportunity.id))
    .returning();
  await recordVerificationEvent(
    tx,
    opportunity,
    actorUserId,
    "invalidated",
    reason,
    materialFields
  );
  return updated;
}

export async function listVerificationHistory(id: string, limit = 100) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db
    .select()
    .from(opportunityVerificationHistory)
    .where(eq(opportunityVerificationHistory.opportunityId, id))
    .orderBy(desc(opportunityVerificationHistory.createdAt))
    .limit(Math.min(limit, 200));
}

export async function listSyncRuns(sourceId?: string, limit = 100) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db
    .select()
    .from(opportunitySyncRuns)
    .where(sourceId ? eq(opportunitySyncRuns.sourceId, sourceId) : undefined)
    .orderBy(desc(opportunitySyncRuns.startedAt))
    .limit(Math.min(limit, 200));
}

export async function listLatestSyncRunsBySource() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db
    .selectDistinctOn([opportunitySyncRuns.sourceId])
    .from(opportunitySyncRuns)
    .orderBy(
      asc(opportunitySyncRuns.sourceId),
      desc(opportunitySyncRuns.startedAt),
      desc(opportunitySyncRuns.id)
    );
}

export async function getSyncRun(id: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [run] = await db
    .select()
    .from(opportunitySyncRuns)
    .where(eq(opportunitySyncRuns.id, id))
    .limit(1);
  return run ?? null;
}

export async function createDraft(
  actorUserId: string,
  input: InsertOpportunity,
  organisationId?: string | null
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async tx => {
    const [created] = await tx
      .insert(opportunities)
      .values({
        ...input,
        status: "draft",
        isPublished: false,
        verifiedBy: null,
        verifiedAt: null,
        publishedAt: null,
      })
      .returning();
    if (organisationId)
      await tx
        .insert(opportunityOrganisations)
        .values({ opportunityId: created.id, organisationId });
    await writeAudit(
      tx,
      actorUserId,
      "opportunity.created",
      "opportunity",
      created.id,
      { status: "draft" }
    );
    return created;
  });
}

export async function updateDraft(
  actorUserId: string,
  id: string,
  input: Partial<InsertOpportunity>,
  organisationId?: string | null
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async tx => {
    const [before] = await tx
      .select()
      .from(opportunities)
      .where(eq(opportunities.id, id))
      .limit(1);
    if (!before) throw new Error("Opportunity not found");
    if (!["draft", "pending_review", "paused"].includes(before.status))
      throw new Error(
        "Only draft, review or paused opportunities can be edited"
      );
    const [beforeOrganisation] = await tx
      .select({ organisationId: opportunityOrganisations.organisationId })
      .from(opportunityOrganisations)
      .where(eq(opportunityOrganisations.opportunityId, id))
      .limit(1);
    const materialFields: string[] = changedMaterialOpportunityFields(
      before as Record<string, unknown>,
      { ...before, ...input } as Record<string, unknown>
    );
    const organisationChanged =
      organisationId !== undefined &&
      (beforeOrganisation?.organisationId ?? null) !== (organisationId ?? null);
    if (organisationChanged) materialFields.push("organisationId");
    const invalidates = materialFields.length > 0;
    const [updated] = await tx
      .update(opportunities)
      .set({
        ...input,
        updatedAt: new Date(),
        status: invalidates ? "pending_review" : before.status,
        ...(invalidates
          ? {
              isPublished: false,
              verifiedBy: null,
              verifiedAt: null,
              verificationEvidence: null,
              autoPublishedAt: null,
              nextReviewAt: null,
            }
          : {}),
      })
      .where(eq(opportunities.id, id))
      .returning();
    if (organisationId !== undefined) {
      await tx
        .delete(opportunityOrganisations)
        .where(eq(opportunityOrganisations.opportunityId, id));
      if (organisationId)
        await tx
          .insert(opportunityOrganisations)
          .values({ opportunityId: id, organisationId });
    }
    if (invalidates)
      await recordVerificationEvent(
        tx,
        before,
        actorUserId,
        "invalidated",
        "Material opportunity or organisation change requires fresh verification.",
        materialFields
      );
    await writeAudit(
      tx,
      actorUserId,
      "opportunity.updated",
      "opportunity",
      id,
      {
        before: { id: before.id, status: before.status },
        after: { id: updated.id, status: updated.status },
        materialFields,
      }
    );
    return updated;
  });
}

export function canTransitionOpportunity(
  from: Opportunity["status"],
  to: Opportunity["status"]
) {
  const allowed: Record<Opportunity["status"], Opportunity["status"][]> = {
    draft: ["pending_review", "closed"],
    pending_review: ["draft", "published", "closed"],
    published: ["paused", "closed", "expired"],
    paused: ["pending_review", "closed"],
    closed: [],
    expired: [],
  };
  return allowed[from].includes(to);
}

export async function verifyOpportunity(
  actorUserId: string,
  id: string,
  evidence: string,
  nextReviewAt: Date
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async tx => {
    const [before] = await tx
      .select()
      .from(opportunities)
      .where(eq(opportunities.id, id))
      .limit(1);
    if (!before) throw new Error("Opportunity not found");
    if (before.status !== "pending_review")
      throw new Error("Only opportunities pending review can be verified");
    if (evidence.trim().length < 20)
      throw new Error("Verification evidence must be at least 20 characters");
    if (nextReviewAt.getTime() <= Date.now())
      throw new Error("Next review date must be in the future");
    if (!before.sourceId || !before.canonicalUrl)
      throw new Error("An official source and canonical URL are required");
    if (before.minAge == null || before.maxAge == null)
      throw new Error("Explicit minimum and maximum age are required");
    if (before.minAge > before.maxAge)
      throw new Error("Minimum age cannot exceed maximum age");
    if (before.classificationNeedsReview)
      throw new Error("Classification must be reviewed before verification");
    if (
      (before.applicationDeadlineAt &&
        before.applicationDeadlineAt <= new Date()) ||
      (before.expiresAt && before.expiresAt <= new Date())
    )
      throw new Error("Application deadline or expiry must be in the future");
    if (!before.applicationDeadlineAt && !before.expiresAt)
      throw new Error("A deadline or expiry date is required");
    const [source] = await tx
      .select()
      .from(opportunitySources)
      .where(eq(opportunitySources.id, before.sourceId))
      .limit(1);
    if (!source?.isActive || source.reliabilityStatus !== "healthy")
      throw new Error("The opportunity source must be active and healthy");
    const verifiedAt = new Date();
    const [updated] = await tx
      .update(opportunities)
      .set({
        verificationEvidence: evidence.trim(),
        nextReviewAt,
        verifiedBy: actorUserId,
        verifiedAt,
        updatedAt: verifiedAt,
      })
      .where(eq(opportunities.id, id))
      .returning();
    await recordVerificationEvent(
      tx,
      updated,
      actorUserId,
      "verified",
      "Administrator recorded fresh verification."
    );
    await writeAudit(
      tx,
      actorUserId,
      "opportunity.verified",
      "opportunity",
      id,
      {
        nextReviewAt,
        verifiedAt,
      }
    );
    return updated;
  });
}

export async function suppressOpportunityForTakedown(
  actorUserId: string,
  id: string,
  reason: string
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async tx => {
    const [before] = await tx
      .select()
      .from(opportunities)
      .where(eq(opportunities.id, id))
      .limit(1);
    if (!before) throw new Error("Opportunity not found");
    if (!before.sourceId || !before.sourceRecordId)
      throw new Error(
        "A source-linked listing identity is required for takedown suppression"
      );
    const now = new Date();
    const [updated] = await tx
      .update(opportunities)
      .set({
        takedownSuppressedAt: before.takedownSuppressedAt ?? now,
        takedownSuppressionReason: reason.trim(),
        status: "closed",
        isPublished: false,
        verifiedBy: null,
        verifiedAt: null,
        verificationEvidence: null,
        autoPublishedAt: null,
        nextReviewAt: null,
        updatedAt: now,
      })
      .where(eq(opportunities.id, id))
      .returning();
    await writeAudit(
      tx,
      actorUserId,
      "opportunity.takedown_suppressed",
      "opportunity",
      id,
      {
        sourceId: before.sourceId,
        sourceRecordId: before.sourceRecordId,
        reason: reason.trim(),
        suppressedAt: updated.takedownSuppressedAt,
      }
    );
    return updated;
  });
}

export function requirePublicationSource(
  before: Pick<Opportunity, "countryCode" | "isRemoteEligible" | "district" | "sourceId">
) {
  if (
    !hasUkLocationOrRemoteEligibility(
      before.countryCode,
      before.isRemoteEligible,
      before.district
    )
  ) {
    throw new PublicationValidationError(
      "Cannot publish without a valid UK location or remote eligibility"
    );
  }
  if (!before.sourceId) {
    throw new PublicationValidationError(
      "Cannot publish without an active source record"
    );
  }
  return before.sourceId;
}

export function requirePublicationEvidence(
  before: Pick<Opportunity,
    "canonicalUrl" | "verificationEvidence" | "verifiedBy" | "verifiedAt" |
    "nextReviewAt" | "minAge" | "maxAge" | "classificationNeedsReview" |
    "applicationDeadlineAt" | "expiresAt">,
  source: Pick<OpportunitySource, "isActive" | "reliabilityStatus"> | undefined
) {
  if (!source?.isActive || source.reliabilityStatus !== "healthy") {
    throw new PublicationValidationError(
      "Cannot publish unless the source is active and healthy"
    );
  }
  if (
    !before.canonicalUrl ||
    !before.verificationEvidence ||
    before.verificationEvidence.trim().length < 20 ||
    !before.verifiedBy ||
    !before.verifiedAt ||
    !before.nextReviewAt ||
    before.nextReviewAt <= new Date() ||
    before.minAge == null ||
    before.maxAge == null ||
    before.minAge > before.maxAge ||
    before.classificationNeedsReview ||
    (before.applicationDeadlineAt &&
      before.applicationDeadlineAt <= new Date()) ||
    (before.expiresAt && before.expiresAt <= new Date()) ||
    (!before.applicationDeadlineAt && !before.expiresAt)
  ) {
    throw new PublicationValidationError(
      "Cannot publish without required verification, review and expiry information"
    );
  }
}

export async function transitionOpportunity(
  actorUserId: string,
  id: string,
  to: Opportunity["status"],
  details: Record<string, unknown> = {}
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async tx => {
    const [before] = await tx
      .select()
      .from(opportunities)
      .where(eq(opportunities.id, id))
      .limit(1)
      .for("update");
    if (!before) throw new Error("Opportunity not found");
    if (!canTransitionOpportunity(before.status, to))
      throw new Error(
        `Invalid opportunity transition: ${before.status} -> ${to}`
      );
    if (to === "published") {
      const sourceId = requirePublicationSource(before);
      const [source] = await tx
        .select()
        .from(opportunitySources)
        .where(eq(opportunitySources.id, sourceId))
        .for("update");
      requirePublicationEvidence(before, source);
      const [submission] = await tx.select().from(listingSubmissions)
        .where(eq(listingSubmissions.opportunityId, id)).for("update");
      if (submission && (submission.status !== "verified" || !submission.permissionConfirmed ||
          submission.sourceId !== sourceId || before.takedownSuppressedAt ||
          !permittedLinks(source, before.canonicalUrl, before.externalApplicationUrl))) {
        throw new PublicationValidationError("Recheck listing permission and approved domains before publishing.");
      }
    }
    const [updated] = await tx
      .update(opportunities)
      .set({
        status: to,
        isPublished: to === "published",
        updatedAt: new Date(),
        ...(to === "paused" || to === "closed"
          ? {
              verifiedBy: null,
              verifiedAt: null,
              verificationEvidence: null,
              autoPublishedAt: null,
              nextReviewAt: null,
            }
          : {}),
        ...(to === "published"
          ? {
              publishedAt: new Date(),
              verifiedBy: actorUserId,
              verifiedAt: new Date(),
            }
          : {}),
        ...(before.status === "paused" && to === "pending_review"
          ? {
              verifiedBy: null,
              verifiedAt: null,
              verificationEvidence: null,
              autoPublishedAt: null,
              nextReviewAt: null,
            }
          : {}),
      })
      .where(eq(opportunities.id, id))
      .returning();
    await writeAudit(tx, actorUserId, `opportunity.${to}`, "opportunity", id, {
      before: { id: before.id, status: before.status },
      after: { id: updated.id, status: updated.status },
      ...details,
    });
    if (to === "published")
      await recordVerificationEvent(
        tx,
        updated,
        actorUserId,
        "published",
        "Fresh verification approved for publication."
      );
    else if (to === "paused")
      await recordVerificationEvent(
        tx,
        before,
        actorUserId,
        "paused",
        typeof details.reason === "string"
          ? details.reason
          : "Paused by administrator."
      );
    else if (to === "closed")
      await recordVerificationEvent(
        tx,
        before,
        actorUserId,
        "closed",
        typeof details.reason === "string"
          ? details.reason
          : "Closed by administrator."
      );
    else if (before.status === "paused" && to === "pending_review")
      await recordVerificationEvent(
        tx,
        before,
        actorUserId,
        "reactivation_requested",
        typeof details.reason === "string"
          ? details.reason
          : "Reactivation requested."
      );
    return updated;
  });
}

/**
 * Expire every published listing whose application deadline or explicit expiry
 * date has passed. Rows are fetched in database-side batches so a catalogue
 * larger than one page is fully covered without loading it all into memory.
 */
export async function expireDueOpportunities(
  actorUserId: string,
  now = new Date(),
  batchSize = 100
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  const expired: Opportunity[] = [];
  while (true) {
    const due = await db
      .select({
        id: opportunities.id,
        applicationDeadlineAt: opportunities.applicationDeadlineAt,
      })
      .from(opportunities)
      .where(
        and(
          eq(opportunities.status, "published"),
          eq(opportunities.isPublished, true),
          or(
            lt(opportunities.applicationDeadlineAt, now),
            lte(opportunities.expiresAt, now)
          )
        )
      )
      .orderBy(
        asc(opportunities.applicationDeadlineAt),
        asc(opportunities.expiresAt),
        asc(opportunities.id)
      )
      .limit(batchSize);
    if (due.length === 0) return expired;

    for (const item of due) {
      expired.push(
        await transitionOpportunity(actorUserId, item.id, "expired", {
          reason:
            item.applicationDeadlineAt && item.applicationDeadlineAt < now
              ? "Application deadline passed"
              : "Listing expiry date passed",
        })
      );
    }
  }
}

export async function listSources() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const rows = await db
    .select()
    .from(opportunitySources)
    .orderBy(asc(opportunitySources.name));
  return rows.map(source => ({
    ...source,
    connectorConfig: source.connectorConfig
      ? {
          configured: true,
          boardName:
            (source.connectorConfig as Record<string, unknown>).boardName ??
            null,
          company:
            (source.connectorConfig as Record<string, unknown>).company ?? null,
        }
      : null,
  }));
}

export async function getSource(id: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const [source] = await db
    .select()
    .from(opportunitySources)
    .where(eq(opportunitySources.id, id))
    .limit(1);
  return source ?? null;
}
export async function createSource(
  actorUserId: string,
  input: InsertOpportunitySource
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async tx => {
    if (input.type === "manual" && input.connectorId)
      throw new Error("Manual sources cannot have an automated connector");
    if (input.connectorId === "workopia" && input.manualOnly === false)
      throw new Error("Workopia sources must be manual-only");
    const [created] = await tx
      .insert(opportunitySources)
      .values({
        ...input,
        manualOnly:
          input.manualOnly ?? (input.type === "manual" || !input.connectorId),
      })
      .returning();
    await writeAudit(
      tx,
      actorUserId,
      "source.created",
      "opportunity_source",
      created.id
    );
    return created;
  });
}
export async function activateSource(actorUserId: string, id: string) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async tx => {
    const [source] = await tx
      .select()
      .from(opportunitySources)
      .where(eq(opportunitySources.id, id))
      .limit(1);
    if (!source) throw new Error("Source not found");
    if (source.connectorId === "workopia" && source.manualOnly !== true)
      throw new Error("Workopia sources must be manual-only before activation");
    validateConnectorSourceConfig(source.connectorId, source.connectorConfig);
    if (
      !source.rightsHolderName?.trim() ||
      !source.permissionEvidenceReference?.trim() ||
      !source.permissionGrantedAt
    )
      throw new Error(
        "Source requires rights-holder permission evidence before activation"
      );
    if (
      !source.approvedDomains?.length ||
      !source.approvedRecruitmentProviderDomains?.length
    )
      throw new Error(
        "Both approved canonical and application domains are required before activation"
      );
    const [activated] = await tx
      .update(opportunitySources)
      .set({ isActive: true, updatedAt: new Date() })
      .where(eq(opportunitySources.id, id))
      .returning();
    await writeAudit(
      tx,
      actorUserId,
      "source.activated",
      "opportunity_source",
      id,
      {
        rightsHolderName: source.rightsHolderName,
        permissionGrantedAt: source.permissionGrantedAt,
        permissionEvidenceReference: source.permissionEvidenceReference,
      }
    );
    return activated;
  });
}

export async function updateSource(
  actorUserId: string,
  id: string,
  input: Partial<InsertOpportunitySource>
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");

  return db.transaction(async tx => {
    const [before] = await tx
      .select()
      .from(opportunitySources)
      .where(eq(opportunitySources.id, id))
      .limit(1);
    if (!before) throw new Error("Source not found");

    const now = new Date();
    if (input.type === "manual" && input.connectorId)
      throw new Error("Manual sources cannot have an automated connector");
    const resultingConnectorId =
      input.connectorId === undefined ? before.connectorId : input.connectorId;
    const resultingType = input.type ?? before.type;
    const resultingManualOnly =
      input.manualOnly ??
      (input.type !== undefined || input.connectorId !== undefined
        ? resultingType === "manual" || resultingConnectorId == null
        : before.manualOnly);
    const repairingLegacyWorkopia =
      before.connectorId === "workopia" &&
      input.isActive === false &&
      resultingManualOnly !== true;
    if (resultingType === "manual" && resultingConnectorId)
      throw new Error("Manual sources cannot have an automated connector");
    if (
      resultingConnectorId === "workopia" &&
      resultingManualOnly !== true &&
      !repairingLegacyWorkopia
    )
      throw new Error("Workopia sources must be manual-only");
    const mergedInput = {
      ...input,
      ...(input.connectorConfig !== undefined
        ? {
            connectorConfig: {
              ...((before.connectorConfig as Record<string, unknown> | null) ??
                {}),
              ...((input.connectorConfig as Record<string, unknown> | null) ??
                {}),
            },
          }
        : {}),
    };
    if (
      mergedInput.autoPublishEnabled === true &&
      !(
        mergedInput.republishingPermissionEvidence ??
        before.republishingPermissionEvidence
      )?.trim()
    ) {
      throw new Error(
        "Automatic publication requires written republishing permission evidence"
      );
    }
    const [updated] = await tx
      .update(opportunitySources)
      .set({
        ...mergedInput,
        ...(repairingLegacyWorkopia ? { manualOnly: true } : {}),
        ...(input.type || input.connectorId !== undefined
          ? {
              manualOnly:
                input.manualOnly ??
                (input.type === "manual" || input.connectorId == null),
            }
          : {}),
        updatedAt: now,
      })
      .where(eq(opportunitySources.id, id))
      .returning();

    const materialSourceFields = [
      "connectorId",
      "connectorConfig",
      "officialUrl",
      "apiEndpoint",
      "type",
      "permittedUse",
      "republishingPermissionEvidence",
      "autoPublishEnabled",
      "autoPublishReviewDays",
      "approvedDomains",
      "approvedRecruitmentProviderDomains",
      "termsOfServiceUrl",
      "sourceAuthority",
      "manualOnly",
    ].filter(
      field =>
        JSON.stringify((before as any)[field]) !==
        JSON.stringify((updated as any)[field])
    );
    if (materialSourceFields.length > 0) {
      const affected = await tx
        .update(opportunities)
        .set({
          status: "pending_review",
          isPublished: false,
          verifiedBy: null,
          verifiedAt: null,
          verificationEvidence: null,
          nextReviewAt: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(opportunities.sourceId, id),
            inArray(opportunities.status, [
              "draft",
              "pending_review",
              "published",
              "paused",
            ])
          )
        )
        .returning();
      for (const opportunity of affected) {
        await recordVerificationEvent(
          tx,
          opportunity,
          actorUserId,
          "invalidated",
          "Material source configuration changed; fresh verification is required.",
          materialSourceFields
        );
      }
    }

    const paused =
      input.isActive === false && before.isActive
        ? await tx
            .update(opportunities)
            .set({
              status: "paused",
              isPublished: false,
              verifiedBy: null,
              verifiedAt: null,
              verificationEvidence: null,
              autoPublishedAt: null,
              nextReviewAt: null,
              updatedAt: now,
            })
            .where(
              and(
                eq(opportunities.sourceId, id),
                eq(opportunities.status, "published")
              )
            )
            .returning({ id: opportunities.id })
        : [];

    for (const opportunity of paused) {
      await writeAudit(
        tx,
        actorUserId,
        "opportunity.paused",
        "opportunity",
        opportunity.id,
        {
          reason: "Source deactivated",
          sourceId: id,
        }
      );
      const [pausedOpportunity] = await tx
        .select()
        .from(opportunities)
        .where(eq(opportunities.id, opportunity.id))
        .limit(1);
      if (pausedOpportunity)
        await recordVerificationEvent(
          tx,
          pausedOpportunity,
          actorUserId,
          "paused",
          "Source deactivated. Fresh verification is required before reactivation."
        );
    }

    await writeAudit(
      tx,
      actorUserId,
      "source.updated",
      "opportunity_source",
      id,
      {
        before,
        after: updated,
        pausedOpportunityIds: paused.map(opportunity => opportunity.id),
      }
    );
    return updated;
  });
}
export async function listOrganisations() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.select().from(organisations).orderBy(asc(organisations.name));
}
export async function createOrganisation(
  actorUserId: string,
  input: InsertOrganisation
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async tx => {
    const [created] = await tx.insert(organisations).values(input).returning();
    await writeAudit(
      tx,
      actorUserId,
      "organisation.created",
      "organisation",
      created.id
    );
    return created;
  });
}
export async function updateOrganisation(
  actorUserId: string,
  id: string,
  input: Partial<InsertOrganisation>
) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db.transaction(async tx => {
    const [before] = await tx
      .select()
      .from(organisations)
      .where(eq(organisations.id, id))
      .limit(1);
    if (!before) throw new Error("Organisation not found");
    const [updated] = await tx
      .update(organisations)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(organisations.id, id))
      .returning();
    if (!updated) throw new Error("Organisation not found");
    const organisationMateriallyChanged =
      before.name !== updated.name || before.website !== updated.website;
    if (organisationMateriallyChanged) {
      const linked = await tx
        .select({ opportunity: opportunities })
        .from(opportunityOrganisations)
        .innerJoin(
          opportunities,
          eq(opportunities.id, opportunityOrganisations.opportunityId)
        )
        .where(eq(opportunityOrganisations.organisationId, id));
      for (const item of linked)
        await invalidateOpportunityVerification(
          tx,
          item.opportunity,
          actorUserId,
          "Organisation identity or website changed.",
          ["organisation.name", "organisation.website"]
        );
    }
    await writeAudit(
      tx,
      actorUserId,
      "organisation.updated",
      "organisation",
      id,
      {
        before: { id: before.id, name: before.name, website: before.website },
        after: { id: updated.id, name: updated.name, website: updated.website },
        verificationInvalidated: organisationMateriallyChanged,
      }
    );
    return updated;
  });
}
export async function listAuditLogs(limit = 100) {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db
    .select()
    .from(adminAuditLogs)
    .orderBy(desc(adminAuditLogs.createdAt))
    .limit(limit);
}

export { WARWICKSHIRE_DISTRICTS };
