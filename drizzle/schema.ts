import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgSchema,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

// ─────────────────────────────────────────────────────────────────────────────
// Reference to Supabase auth.users (managed by Supabase, NOT owned by us).
// Defined first so other tables can reference it. We never create/alter/query
// this table — it exists in the `auth` schema, managed by Supabase Auth.
// ─────────────────────────────────────────────────────────────────────────────

const auth = pgSchema("auth");

export const authUsers = auth.table("users", {
  id: uuid("id").primaryKey(),
  email: varchar("email", { length: 320 }),
  rawUserMetaData: jsonb("raw_user_meta_data"),
  createdAt: timestamp("created_at", { withTimezone: true }),
});

export type AuthUser = typeof authUsers.$inferSelect;

// ─────────────────────────────────────────────────────────────────────────────
// Enums (PostgreSQL native enums)
// ─────────────────────────────────────────────────────────────────────────────

export const userRoleEnum = pgEnum("user_role", [
  "student",
  "employer",
  "admin",
]);
export const opportunityTypeEnum = pgEnum("opportunity_type", [
  "apprenticeship",
  "internship",
  "traineeship",
  "part_time",
  "full_time",
  "volunteering",
  "work_experience",
]);
export const opportunityStatusEnum = pgEnum("opportunity_status", [
  "draft",
  "pending_review",
  "published",
  "paused",
  "closed",
  "expired",
]);
export const applicationStageEnum = pgEnum("application_stage", [
  "interested",
  "started",
  "submitted",
  "under_review",
  "interview",
  "offer",
  "rejected",
  "withdrawn",
]);
export const notificationTypeEnum = pgEnum("notification_type", [
  "application_update",
  "deadline_reminder",
  "new_opportunity",
  "message",
  "system",
]);
export const outboxStatusEnum = pgEnum("outbox_status", [
  "pending",
  "processing",
  "sent",
  "failed",
  "dead_letter",
]);
export const sourceTypeEnum = pgEnum("source_type", [
  "api",
  "rss",
  "web_scrape",
  "manual",
  "email_parse",
]);
export const reliabilityStatusEnum = pgEnum("reliability_status", [
  "unknown",
  "healthy",
  "degraded",
  "unhealthy",
]);
export const syncRunStatusEnum = pgEnum("sync_run_status", [
  "running",
  "success",
  "partial",
  "failed",
  "rejected_for_safety",
  "skipped",
]);
export const verificationEventEnum = pgEnum("verification_event", [
  "verified",
  "published",
  "invalidated",
  "paused",
  "reactivation_requested",
  "closed",
]);
export const organisationTypeEnum = pgEnum("organisation_type", [
  "employer",
  "training_provider",
  "college",
  "university",
  "charity",
  "government",
  "agency",
  "other",
]);
export const curatedResourceKindEnum = pgEnum("curated_resource_kind", [
  "career",
  "learning",
  "support",
]);
export const mentoringRequestStatusEnum = pgEnum("mentoring_request_status", [
  "pending",
  "approved",
  "declined",
  "withdrawn",
]);

// ─────────────────────────────────────────────────────────────────────────────
// Legacy users table retained to represent the existing database object.
// Supabase Auth is the active identity provider; application authentication
// must not read from or write to this table. Do not add new features here.
// ─────────────────────────────────────────────────────────────────────────────

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  openId: varchar("open_id", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("login_method", { length: 64 }),
  role: varchar("role", { length: 32 }).notNull().default("user"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  lastSignedIn: timestamp("last_signed_in", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Profiles (core user profile, 1:1 with auth.users)
// ─────────────────────────────────────────────────────────────────────────────

export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    displayName: varchar("display_name", { length: 120 }),
    timezone: varchar("timezone", { length: 64 })
      .notNull()
      .default("Europe/London"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [uniqueIndex("profiles_user_id_idx").on(t.userId)]
).enableRLS();

export type Profile = typeof profiles.$inferSelect;
export type InsertProfile = typeof profiles.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Student profiles (onboarding data, progressive collection)
// ─────────────────────────────────────────────────────────────────────────────

export const studentProfiles = pgTable(
  "student_profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    ageBand: varchar("age_band", { length: 32 }),
    district: varchar("district", { length: 64 }),
    travelDistancePreference: varchar("travel_distance_preference", {
      length: 32,
    }),
    happyToRelocate: boolean("happy_to_relocate").notNull().default(false),
    educationLevel: varchar("education_level", { length: 64 }),
    interests: text("interests").array().notNull().default([]),
    routesOfInterest: text("routes_of_interest").array().notNull().default([]),
    goals: text("goals"),
    accessibilityNeeds: text("accessibility_needs"),
    onboardingCompleted: boolean("onboarding_completed")
      .notNull()
      .default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [uniqueIndex("student_profiles_user_id_idx").on(t.userId)]
).enableRLS();

export type StudentProfile = typeof studentProfiles.$inferSelect;
export type InsertStudentProfile = typeof studentProfiles.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// User roles (server-controlled RBAC, never trusted from client)
// ─────────────────────────────────────────────────────────────────────────────

export const userRoles = pgTable(
  "user_roles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    role: userRoleEnum("role").notNull().default("student"),
    grantedAt: timestamp("granted_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    grantedBy: uuid("granted_by").references(() => authUsers.id),
  },
  t => [
    index("user_roles_user_id_idx").on(t.userId),
    uniqueIndex("user_roles_user_id_role_idx").on(t.userId, t.role),
  ]
).enableRLS();

export type UserRole = typeof userRoles.$inferSelect;
export type InsertUserRole = typeof userRoles.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Organisations
// ─────────────────────────────────────────────────────────────────────────────

export const organisations = pgTable(
  "organisations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 255 }).notNull(),
    type: organisationTypeEnum("type"),
    website: varchar("website", { length: 512 }),
    description: text("description"),
    location: varchar("location", { length: 255 }),
    isVerified: boolean("is_verified").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [index("organisations_name_idx").on(t.name)]
).enableRLS();

export type Organisation = typeof organisations.$inferSelect;
export type InsertOrganisation = typeof organisations.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Opportunity sources (registry)
// ─────────────────────────────────────────────────────────────────────────────

export const opportunitySources = pgTable(
  "opportunity_sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 255 }).notNull(),
    organisation: varchar("organisation", { length: 255 }),
    type: sourceTypeEnum("type").notNull(),
    officialUrl: varchar("official_url", { length: 512 }),
    apiEndpoint: varchar("api_endpoint", { length: 512 }),
    connectorId: varchar("connector_id", { length: 64 }),
    connectorConfig: jsonb("connector_config"),
    approvedDomains: text("approved_domains").array().notNull().default([]),
    approvedRecruitmentProviderDomains: text(
      "approved_recruitment_provider_domains"
    )
      .array()
      .notNull()
      .default([]),
    authRequired: boolean("auth_required").notNull().default(false),
    apiKeyReference: varchar("api_key_reference", { length: 128 }),
    permittedUse: text("permitted_use"),
    republishingPermissionEvidence: text("republishing_permission_evidence"),
    rightsHolderName: varchar("rights_holder_name", { length: 255 }),
    permissionEvidenceReference: text("permission_evidence_reference"),
    permissionGrantedAt: timestamp("permission_granted_at", {
      mode: "date",
      withTimezone: true,
    }),
    autoPublishEnabled: boolean("auto_publish_enabled")
      .notNull()
      .default(false),
    autoPublishReviewDays: integer("auto_publish_review_days")
      .notNull()
      .default(14),
    termsOfServiceUrl: varchar("terms_of_service_url", { length: 512 }),
    retrievalSchedule: varchar("retrieval_schedule", { length: 64 }),
    rateLimit: varchar("rate_limit", { length: 64 }),
    lastSuccessfulSync: timestamp("last_successful_sync", {
      withTimezone: true,
    }),
    lastFailedSync: timestamp("last_failed_sync", { withTimezone: true }),
    reliabilityStatus: reliabilityStatusEnum("reliability_status")
      .notNull()
      .default("unknown"),
    sourceAuthority: varchar("source_authority", { length: 64 }),
    administratorOwner: varchar("administrator_owner", { length: 255 }),
    manualOnly: boolean("manual_only").notNull().default(false),
    legitimateEmptyAllowed: boolean("legitimate_empty_allowed")
      .notNull()
      .default(false),
    minimumFeedCount: integer("minimum_feed_count"),
    minimumRetentionPercent: integer("minimum_retention_percent"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [index("opportunity_sources_name_idx").on(t.name)]
).enableRLS();

export type OpportunitySource = typeof opportunitySources.$inferSelect;
export type InsertOpportunitySource = typeof opportunitySources.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Opportunities (canonical opportunity records)
// ─────────────────────────────────────────────────────────────────────────────

export const opportunities = pgTable(
  "opportunities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description").notNull(),
    summary: text("summary"),
    type: opportunityTypeEnum("type").notNull(),
    category: varchar("category", { length: 64 }),
    route: varchar("route", { length: 64 }),
    status: opportunityStatusEnum("status").notNull().default("draft"),
    location: varchar("location", { length: 255 }),
    district: varchar("district", { length: 64 }),
    townCity: varchar("town_city", { length: 120 }),
    region: varchar("region", { length: 120 }),
    countryCode: varchar("country_code", { length: 2 }),
    workplaceLatitude: numeric("workplace_latitude", {
      precision: 9,
      scale: 6,
    }),
    workplaceLongitude: numeric("workplace_longitude", {
      precision: 9,
      scale: 6,
    }),
    deliveryMethod: varchar("delivery_method", { length: 32 }),
    isRemoteEligible: boolean("is_remote_eligible").notNull().default(false),
    minAge: integer("min_age"),
    maxAge: integer("max_age"),
    educationRequirements: text("education_requirements"),
    qualificationRequirements: text("qualification_requirements"),
    requiredSkills: text("required_skills").array().notNull().default([]),
    salaryMin: numeric("salary_min", { precision: 10, scale: 2 }),
    salaryMax: numeric("salary_max", { precision: 10, scale: 2 }),
    compensationText: text("compensation_text"),
    applicationOpensAt: timestamp("application_opens_at", {
      withTimezone: true,
    }),
    applicationDeadlineAt: timestamp("application_deadline_at", {
      withTimezone: true,
    }),
    startDateAt: timestamp("start_date_at", { withTimezone: true }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    externalApplicationUrl: varchar("external_application_url", {
      length: 1024,
    }),
    applicationInstructions: text("application_instructions"),
    sourceId: uuid("source_id").references(() => opportunitySources.id, {
      onDelete: "set null",
    }),
    sourceRecordId: varchar("source_record_id", { length: 255 }),
    canonicalUrl: varchar("canonical_url", { length: 1024 }),
    verifiedBy: uuid("verified_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    verificationEvidence: text("verification_evidence"),
    autoPublishedAt: timestamp("auto_published_at", { withTimezone: true }),
    nextReviewAt: timestamp("next_review_at", { withTimezone: true }),
    classificationNeedsReview: boolean("classification_needs_review")
      .notNull()
      .default(false),
    takedownSuppressedAt: timestamp("takedown_suppressed_at", {
      withTimezone: true,
    }),
    takedownSuppressionReason: text("takedown_suppression_reason"),
    isPublished: boolean("is_published").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [
    index("opportunities_status_idx").on(t.status),
    index("opportunities_type_idx").on(t.type),
    index("opportunities_category_idx").on(t.category),
    index("opportunities_route_idx").on(t.route),
    index("opportunities_deadline_idx").on(t.applicationDeadlineAt),
    index("opportunities_source_id_idx").on(t.sourceId),
    index("opportunities_is_published_idx").on(t.isPublished),
    index("opportunities_expires_at_idx").on(t.expiresAt),
    uniqueIndex("opportunities_canonical_url_unique_idx").on(t.canonicalUrl),
    uniqueIndex("opportunities_source_record_unique_idx").on(
      t.sourceId,
      t.sourceRecordId
    ),
  ]
).enableRLS();

export type Opportunity = typeof opportunities.$inferSelect;
export type InsertOpportunity = typeof opportunities.$inferInsert;

export const listingSubmissions = pgTable(
  "listing_submissions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    origin: varchar("origin", { length: 12, enum: ["employer", "partner"] }).notNull(),
    status: varchar("status", { length: 16, enum: ["pending", "verified", "rejected"] }).notNull().default("pending"),
    payload: jsonb("payload").notNull(),
    contactEmail: varchar("contact_email", { length: 254 }),
    permissionConfirmed: boolean("permission_confirmed").notNull(),
    sourceId: uuid("source_id").references(() => opportunitySources.id),
    opportunityId: uuid("opportunity_id").unique().references(() => opportunities.id),
    reviewedBy: uuid("reviewed_by").references(() => authUsers.id, {onDelete:"set null"}),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    rejectionReason: text("rejection_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [index("listing_submissions_queue").on(t.status, t.createdAt)]
);

// ─────────────────────────────────────────────────────────────────────────────
// Persistent ingestion diagnostics and verification history
// ─────────────────────────────────────────────────────────────────────────────

export const opportunitySyncRuns = pgTable(
  "opportunity_sync_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id").references(() => opportunitySources.id, {
      onDelete: "set null",
    }),
    initiatedBy: uuid("initiated_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    correlationId: varchar("correlation_id", { length: 128 }),
    status: syncRunStatusEnum("status").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    fetchedCount: integer("fetched_count").notNull().default(0),
    insertedCount: integer("inserted_count").notNull().default(0),
    updatedCount: integer("updated_count").notNull().default(0),
    skippedCount: integer("skipped_count").notNull().default(0),
    closedCount: integer("closed_count").notNull().default(0),
    errorCount: integer("error_count").notNull().default(0),
    pagesFetched: integer("pages_fetched").notNull().default(0),
    safetyDecision: varchar("safety_decision", { length: 64 }),
    safetyReason: varchar("safety_reason", { length: 2000 }),
    warnings: jsonb("warnings"),
    errors: jsonb("errors"),
  },
  t => [
    index("opportunity_sync_runs_source_started_idx").on(
      t.sourceId,
      t.startedAt
    ),
    index("opportunity_sync_runs_status_idx").on(t.status),
    index("opportunity_sync_runs_correlation_idx").on(t.correlationId),
  ]
).enableRLS();

export type OpportunitySyncRun = typeof opportunitySyncRuns.$inferSelect;
export type InsertOpportunitySyncRun = typeof opportunitySyncRuns.$inferInsert;

export const opportunityVerificationHistory = pgTable(
  "opportunity_verification_history",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    actorUserId: uuid("actor_user_id").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    event: verificationEventEnum("event").notNull(),
    reason: varchar("reason", { length: 2000 }),
    evidenceSnapshot: text("evidence_snapshot"),
    sourceId: uuid("source_id"),
    canonicalUrl: varchar("canonical_url", { length: 1024 }),
    organisationSnapshot: jsonb("organisation_snapshot"),
    materialFields: jsonb("material_fields"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [
    index("opportunity_verification_history_opportunity_idx").on(
      t.opportunityId,
      t.createdAt
    ),
  ]
).enableRLS();

export type OpportunityVerificationHistory =
  typeof opportunityVerificationHistory.$inferSelect;
export type InsertOpportunityVerificationHistory =
  typeof opportunityVerificationHistory.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Opportunity organisations (many-to-many) — created AFTER opportunities
// ─────────────────────────────────────────────────────────────────────────────

export const opportunityOrganisations = pgTable(
  "opportunity_organisations",
  {
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    organisationId: uuid("organisation_id")
      .notNull()
      .references(() => organisations.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 64 }).notNull().default("provider"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [
    uniqueIndex("opportunity_organisations_opp_org_idx").on(
      t.opportunityId,
      t.organisationId
    ),
    index("opportunity_organisations_opportunity_id_idx").on(t.opportunityId),
    index("opportunity_organisations_organisation_id_idx").on(t.organisationId),
  ]
).enableRLS();

export type OpportunityOrganisation =
  typeof opportunityOrganisations.$inferSelect;
export type InsertOpportunityOrganisation =
  typeof opportunityOrganisations.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Saved opportunities
// ─────────────────────────────────────────────────────────────────────────────

export const savedOpportunities = pgTable(
  "saved_opportunities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    savedAt: timestamp("saved_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    notes: text("notes"),
  },
  t => [
    index("saved_opportunities_user_id_idx").on(t.userId),
    uniqueIndex("saved_opportunities_user_id_opportunity_id_idx").on(
      t.userId,
      t.opportunityId
    ),
  ]
).enableRLS();

export type SavedOpportunity = typeof savedOpportunities.$inferSelect;
export type InsertSavedOpportunity = typeof savedOpportunities.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Student applications + events + tasks
// ─────────────────────────────────────────────────────────────────────────────

export const studentApplications = pgTable(
  "student_applications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    opportunityId: uuid("opportunity_id")
      .notNull()
      .references(() => opportunities.id, { onDelete: "cascade" }),
    stage: applicationStageEnum("stage").notNull().default("interested"),
    isSubmitted: boolean("is_submitted").notNull().default(false),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [
    index("student_applications_user_id_idx").on(t.userId),
    index("student_applications_opportunity_id_idx").on(t.opportunityId),
    index("student_applications_stage_idx").on(t.stage),
    uniqueIndex("student_applications_user_opportunity_idx").on(
      t.userId,
      t.opportunityId
    ),
  ]
).enableRLS();

export type StudentApplication = typeof studentApplications.$inferSelect;
export type InsertStudentApplication = typeof studentApplications.$inferInsert;

export const trackerItemDates = pgTable(
  "tracker_item_dates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => studentApplications.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 12, enum: ["deadline", "interview", "follow-up", "custom"] }).notNull(),
    label: varchar("label", { length: 80 }),
    day: date("day").notNull(),
    clock: varchar("clock", { length: 5 }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  t => [index("tracker_dates_application_day_idx").on(t.applicationId, t.day)]
);

export const applicationEvents = pgTable(
  "application_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => studentApplications.id, { onDelete: "cascade" }),
    stage: applicationStageEnum("stage").notNull(),
    changedBy: uuid("changed_by")
      .notNull()
      .references(() => authUsers.id),
    changedAt: timestamp("changed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    reason: text("reason"),
  },
  t => [index("application_events_application_id_idx").on(t.applicationId)]
).enableRLS();

export type ApplicationEvent = typeof applicationEvents.$inferSelect;
export type InsertApplicationEvent = typeof applicationEvents.$inferInsert;

export const applicationTasks = pgTable(
  "application_tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    applicationId: uuid("application_id")
      .notNull()
      .references(() => studentApplications.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    dueAt: timestamp("due_at", { withTimezone: true }),
    isCompleted: boolean("is_completed").notNull().default(false),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [index("application_tasks_application_id_idx").on(t.applicationId)]
).enableRLS();

export type ApplicationTask = typeof applicationTasks.$inferSelect;
export type InsertApplicationTask = typeof applicationTasks.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Resumes
// ─────────────────────────────────────────────────────────────────────────────

export const resumes = pgTable(
  "resumes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    fileName: varchar("file_name", { length: 255 }).notNull(),
    storagePath: varchar("storage_path", { length: 512 }).notNull(),
    contentType: varchar("content_type", { length: 128 }),
    fileSizeBytes: integer("file_size_bytes"),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [
    index("resumes_user_id_idx").on(t.userId),
    index("resumes_is_default_idx").on(t.isDefault),
  ]
).enableRLS();

export type Resume = typeof resumes.$inferSelect;
export type InsertResume = typeof resumes.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Structured CV documents — private student-owned content
// ─────────────────────────────────────────────────────────────────────────────

export const cvDocuments = pgTable(
  "cv_documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 120 }).notNull(),
    template: varchar("template", { length: 32 }).notNull().default("clean"),
    content: jsonb("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [
    index("cv_documents_user_id_idx").on(t.userId),
    index("cv_documents_updated_at_idx").on(t.updatedAt),
  ]
).enableRLS();

export type CvDocument = typeof cvDocuments.$inferSelect;
export type InsertCvDocument = typeof cvDocuments.$inferInsert;

export const ucasDrafts = pgTable(
  "ucas_drafts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
    slot: integer("slot").notNull(),
    title: varchar("title", { length: 80 }).notNull(),
    motivation: text("motivation").notNull().default(""),
    studies: text("studies").notNull().default(""),
    experience: text("experience").notNull().default(""),
    revision: integer("revision").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  t => [uniqueIndex("ucas_owner_slot").on(t.userId, t.slot)]
);

// ─────────────────────────────────────────────────────────────────────────────
// Curated career, learning and support resources — source-backed content
// ─────────────────────────────────────────────────────────────────────────────

export const curatedResources = pgTable(
  "curated_resources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: curatedResourceKindEnum("kind").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    summary: text("summary").notNull(),
    organisation: varchar("organisation", { length: 255 }),
    officialUrl: varchar("official_url", { length: 1024 }).notNull(),
    sourceUrl: varchar("source_url", { length: 1024 }).notNull(),
    eligibility: text("eligibility"),
    location: varchar("location", { length: 255 }),
    route: varchar("route", { length: 64 }),
    tags: text("tags").array().notNull().default([]),
    isPublished: boolean("is_published").notNull().default(false),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewDueAt: timestamp("review_due_at", { withTimezone: true }),
    reviewedBy: uuid("reviewed_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [
    index("curated_resources_kind_idx").on(t.kind),
    index("curated_resources_published_idx").on(t.isPublished),
    index("curated_resources_review_due_idx").on(t.reviewDueAt),
  ]
).enableRLS();

export type CuratedResource = typeof curatedResources.$inferSelect;
export type InsertCuratedResource = typeof curatedResources.$inferInsert;

export const pathwayPlans = pgTable(
  "pathway_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    route: varchar("route", { length: 64 }),
    goal: text("goal"),
    steps: jsonb("steps").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [
    index("pathway_plans_user_id_idx").on(t.userId),
    index("pathway_plans_updated_at_idx").on(t.updatedAt),
  ]
).enableRLS();

export type PathwayPlan = typeof pathwayPlans.$inferSelect;
export type InsertPathwayPlan = typeof pathwayPlans.$inferInsert;

export const mentoringRequests = pgTable(
  "mentoring_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    requestType: varchar("request_type", { length: 64 }).notNull(),
    message: text("message").notNull(),
    status: mentoringRequestStatusEnum("status").notNull().default("pending"),
    reviewedBy: uuid("reviewed_by").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    reviewReason: text("review_reason"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [
    index("mentoring_requests_user_id_idx").on(t.userId),
    index("mentoring_requests_status_idx").on(t.status),
  ]
).enableRLS();

export type MentoringRequest = typeof mentoringRequests.$inferSelect;
export type InsertMentoringRequest = typeof mentoringRequests.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Notifications + preferences + outbox
// ─────────────────────────────────────────────────────────────────────────────

export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    type: notificationTypeEnum("type").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    content: text("content").notNull(),
    isRead: boolean("is_read").notNull().default(false),
    readAt: timestamp("read_at", { withTimezone: true }),
    linkUrl: varchar("link_url", { length: 1024 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [
    index("notifications_user_id_idx").on(t.userId),
    index("notifications_is_read_idx").on(t.isRead),
    index("notifications_created_at_idx").on(t.createdAt),
  ]
).enableRLS();

export type Notification = typeof notifications.$inferSelect;
export type InsertNotification = typeof notifications.$inferInsert;

export const displayPreferences = pgTable("display_preferences", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => authUsers.id, { onDelete: "cascade" }),
  calmMode: boolean("calm_mode").notNull().default(false),
  largeText: boolean("large_text").notNull().default(false),
}).enableRLS();

export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    emailEnabled: boolean("email_enabled").notNull().default(false),
    inAppEnabled: boolean("in_app_enabled").notNull().default(true),
    deadlineReminders: boolean("deadline_reminders").notNull().default(true),
    newOpportunities: boolean("new_opportunities").notNull().default(true),
    opportunityGoLiveOptIn: boolean("opportunity_go_live_opt_in").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [uniqueIndex("notification_preferences_user_id_idx").on(t.userId)]
).enableRLS();

export type NotificationPreference =
  typeof notificationPreferences.$inferSelect;
export type InsertNotificationPreference =
  typeof notificationPreferences.$inferInsert;

export const notificationOutbox = pgTable(
  "notification_outbox",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => authUsers.id, { onDelete: "cascade" }),
    type: notificationTypeEnum("type").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    content: text("content").notNull(),
    linkUrl: varchar("link_url", { length: 1024 }),
    status: outboxStatusEnum("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }),
    lastError: text("last_error"),
    providerMessageId: varchar("provider_message_id", { length: 255 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
  },
  t => [
    index("notification_outbox_status_idx").on(t.status),
    index("notification_outbox_next_attempt_idx").on(t.nextAttemptAt),
    index("notification_outbox_user_id_idx").on(t.userId),
  ]
).enableRLS();

export type NotificationOutbox = typeof notificationOutbox.$inferSelect;
export type InsertNotificationOutbox = typeof notificationOutbox.$inferInsert;

// ─────────────────────────────────────────────────────────────────────────────
// Admin audit logs
// ─────────────────────────────────────────────────────────────────────────────

export const adminAuditLogs = pgTable(
  "admin_audit_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actorUserId: uuid("actor_user_id").references(() => authUsers.id, {
      onDelete: "set null",
    }),
    action: varchar("action", { length: 128 }).notNull(),
    targetType: varchar("target_type", { length: 64 }).notNull(),
    targetId: uuid("target_id"),
    details: jsonb("details"),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: varchar("user_agent", { length: 512 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  t => [
    index("admin_audit_logs_actor_id_idx").on(t.actorUserId),
    index("admin_audit_logs_target_idx").on(t.targetType, t.targetId),
    index("admin_audit_logs_created_at_idx").on(t.createdAt),
  ]
).enableRLS();

export type AdminAuditLog = typeof adminAuditLogs.$inferSelect;
export type InsertAdminAuditLog = typeof adminAuditLogs.$inferInsert;
