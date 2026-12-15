import { TRPCError } from "@trpc/server";
import { isIP } from "node:net";
import { hasUkLocationOrRemoteEligibility } from "@shared/location-eligibility";
import { z } from "zod";
import { adminProcedure, router } from "../_core/trpc";
import { ENV } from "../_core/env";
import {
  dryRunOpportunitySource,
  syncActiveOpportunitySources,
} from "../_core/connectors/ingestion";
import {
  listConnectors,
  validateConnectorSourceConfig,
} from "../_core/connectors/registry";
import { buildRuntimeDiagnostics } from "../runtimeDiagnostics";
import {
  createDraft,
  createOrganisation,
  createSource,
  activateSource,
  getSource,
  expireDueOpportunities,
  PublicationValidationError,
  getAdminDashboard,
  getAdminOpportunity,
  getSyncRun,
  listLatestSyncRunsBySource,
  listAdminOpportunities,
  listAuditLogs,
  listOrganisations,
  listSyncRuns,
  listSources,
  listVerificationHistory,
  transitionOpportunity,
  suppressOpportunityForTakedown,
  updateDraft,
  updateOrganisation,
  verifyOpportunity,
  updateSource,
} from "../db/opportunities";

const opportunityType = z.enum([
  "apprenticeship",
  "internship",
  "traineeship",
  "part_time",
  "full_time",
  "volunteering",
  "work_experience",
]);
const status = z.enum([
  "draft",
  "pending_review",
  "published",
  "paused",
  "closed",
  "expired",
]);
const sourceType = z.enum([
  "api",
  "rss",
  "web_scrape",
  "manual",
  "email_parse",
]);
const reliabilityStatus = z.enum([
  "unknown",
  "healthy",
  "degraded",
  "unhealthy",
]);
function isPermissionEvidenceReference(value: string) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password
    );
  } catch {
    const path = value.replace(/\\/g, "/");
    return (
      (path.startsWith("/") || path.includes("/")) &&
      !path.split("/").some(segment => segment === ".." || segment === ".")
    );
  }
}

const domainName = z.string().trim().min(1).max(253).refine(value => {
  const domain = value.toLowerCase().replace(/\.$/, "");
  return isIP(domain) === 0 && domain.length <= 253 && domain.split(".").length >= 2 &&
    domain.split(".").every(label => label.length >= 1 && label.length <= 63 &&
      /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label));
}, "Use a bare DNS hostname without scheme, path, wildcard, or port");
const organisationType = z.enum([
  "employer",
  "training_provider",
  "college",
  "university",
  "charity",
  "government",
  "agency",
  "other",
]);

type OpportunityCoordinates = {
  workplaceLatitude?: number | null;
  workplaceLongitude?: number | null;
};

function validateCoordinatePair(
  value: OpportunityCoordinates,
  ctx: z.RefinementCtx
) {
  const hasLatitude = value.workplaceLatitude !== undefined;
  const hasLongitude = value.workplaceLongitude !== undefined;
  if (hasLatitude !== hasLongitude) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [hasLatitude ? "workplaceLongitude" : "workplaceLatitude"],
      message: "Workplace latitude and longitude must be supplied together.",
    });
    return;
  }
  if (
    hasLatitude &&
    hasLongitude &&
    (value.workplaceLatitude === null) !==
      (value.workplaceLongitude === null)
  ) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: [
        value.workplaceLatitude === null
          ? "workplaceLongitude"
          : "workplaceLatitude",
      ],
      message: "Both workplace coordinates must be set or cleared together.",
    });
  }
}

const dateField = z.coerce.date().nullable().optional();
const grantDateField = z.coerce.date().nullable().optional().refine(
  date => date == null || (!Number.isNaN(date.getTime()) && date <= new Date()),
  "Grant date must be valid and no later than today"
);
const opportunityFieldsSchema = z.object({
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().min(1).max(30000),
  summary: z.string().trim().max(1000).nullable().optional(),
  type: opportunityType,
  category: z.string().trim().max(64).nullable().optional(),
  route: z.string().trim().max(64).nullable().optional(),
  location: z.string().trim().max(255).nullable().optional(),
  district: z.string().trim().max(64).nullable().optional(),
  townCity: z.string().trim().max(120).nullable().optional(),
  region: z.string().trim().max(120).nullable().optional(),
  countryCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/)
    .transform(value => value.toUpperCase())
    .nullable()
    .optional(),
  workplaceLatitude: z.number().min(-90).max(90).nullable().optional(),
  workplaceLongitude: z.number().min(-180).max(180).nullable().optional(),
  deliveryMethod: z.string().trim().max(32).nullable().optional(),
  isRemoteEligible: z.boolean().default(false),
  minAge: z.number().int().min(13).max(100).nullable().optional(),
  maxAge: z.number().int().min(13).max(100).nullable().optional(),
  educationRequirements: z.string().trim().max(5000).nullable().optional(),
  qualificationRequirements: z.string().trim().max(5000).nullable().optional(),
  requiredSkills: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  salaryMin: z.string().trim().max(32).nullable().optional(),
  salaryMax: z.string().trim().max(32).nullable().optional(),
  compensationText: z.string().trim().max(1000).nullable().optional(),
  applicationOpensAt: dateField,
  applicationDeadlineAt: dateField,
  startDateAt: dateField,
  expiresAt: dateField,
  externalApplicationUrl: z.string().url().max(1024).nullable().optional(),
  applicationInstructions: z.string().trim().max(5000).nullable().optional(),
  sourceId: z.string().uuid().nullable().optional(),
  sourceRecordId: z.string().trim().max(255).nullable().optional(),
  canonicalUrl: z.string().url().max(1024).nullable().optional(),
  verificationEvidence: z.string().trim().max(10000).nullable().optional(),
  nextReviewAt: dateField,
  classificationNeedsReview: z.boolean().optional(),
  organisationId: z.string().uuid().nullable().optional(),
});
export const opportunityFields =
  opportunityFieldsSchema.superRefine(validateCoordinatePair);

const sourceChanges = z.object({
  name: z.string().trim().min(1).max(255),
  organisation: z.string().trim().max(255).nullable().optional(),
  type: sourceType,
  officialUrl: z.string().url().max(512).nullable().optional(),
  apiEndpoint: z.string().url().max(512).nullable().optional(),
  connectorId: z
    .enum(["greenhouse", "ashby", "lever", "workopia"])
    .nullable()
    .optional(),
  connectorConfig: z
    .object({
      boardToken: z.string().trim().min(1).max(255).optional(),
      boardName: z.string().trim().min(1).max(255).optional(),
      company: z.string().trim().min(1).max(255).optional(),
    })
    .nullable()
    .optional(),
  authRequired: z.boolean().optional(),
  permittedUse: z.string().trim().max(5000).nullable().optional(),
  rightsHolderName: z.string().trim().min(2).max(255).nullable().optional(),
  permissionEvidenceReference: z
    .string()
    .trim()
    .min(8)
    .max(10000)
    .refine(isPermissionEvidenceReference, "Use an HTTPS evidence link or a file path")
    .nullable()
    .optional(),
  permissionGrantedAt: grantDateField,
  republishingPermissionEvidence: z
    .string()
    .trim()
    .max(10000)
    .nullable()
    .optional(),
  approvedDomains: z
    .array(domainName)
    .max(50)
    .optional(),
  approvedRecruitmentProviderDomains: z
    .array(domainName)
    .max(50)
    .optional(),
  autoPublishEnabled: z.boolean().optional(),
  autoPublishReviewDays: z.number().int().min(1).max(90).optional(),
  termsOfServiceUrl: z.string().url().max(512).nullable().optional(),
  retrievalSchedule: z.string().trim().max(64).nullable().optional(),
  rateLimit: z.string().trim().max(64).nullable().optional(),
  sourceAuthority: z.string().trim().max(64).nullable().optional(),
  administratorOwner: z.string().trim().max(255).nullable().optional(),
  reliabilityStatus: reliabilityStatus.optional(),
  manualOnly: z.boolean().optional(),
  legitimateEmptyAllowed: z.boolean().optional(),
  minimumFeedCount: z.number().int().min(0).max(1000000).nullable().optional(),
  minimumRetentionPercent: z
    .number()
    .int()
    .min(0)
    .max(100)
    .nullable()
    .optional(),
  isActive: z.boolean().optional(),
});

const sourceFields = sourceChanges.extend({
  authRequired: z.boolean().default(false),
  reliabilityStatus: reliabilityStatus.default("unknown"),
  isActive: z.boolean().default(false),
});

const organisationChanges = z.object({
  name: z.string().trim().min(1).max(255),
  type: organisationType.nullable().optional(),
  website: z.string().url().max(512).nullable().optional(),
  description: z.string().trim().max(5000).nullable().optional(),
  location: z.string().trim().max(255).nullable().optional(),
  isVerified: z.boolean().optional(),
});

const organisationFields = organisationChanges.extend({
  isVerified: z.boolean().default(false),
});

const nonEmptyChanges = <T extends z.ZodRawShape>(schema: z.ZodObject<T>) =>
  schema.partial().refine(changes => Object.keys(changes).length > 0, {
    message: "At least one change is required",
  });

function toDbInput(input: z.infer<typeof opportunityFields>) {
  const { organisationId, ...values } = input;
  return { values, organisationId };
}

function assertPublishable(opportunity: any) {
  const failures: string[] = [];
  if (!opportunity.title?.trim() || !opportunity.description?.trim())
    failures.push("title and description");
  if (!opportunity.type) failures.push("opportunity type");
  if (
    !hasUkLocationOrRemoteEligibility(
      opportunity.countryCode,
      opportunity.isRemoteEligible,
      opportunity.district
    )
  )
    failures.push("valid UK location or remote eligibility");
  if (!opportunity.sourceId || !opportunity.canonicalUrl)
    failures.push("official source and canonical URL");
  if (!opportunity.sourceActive) failures.push("active source record");
  if (!opportunity.verificationEvidence) failures.push("verification evidence");
  if (opportunity.minAge == null || opportunity.maxAge == null)
    failures.push("explicit age eligibility");
  if (
    opportunity.minAge != null &&
    opportunity.maxAge != null &&
    opportunity.minAge > opportunity.maxAge
  )
    failures.push("valid age range");
  if (!opportunity.applicationDeadlineAt && !opportunity.expiresAt)
    failures.push("deadline or rolling expiry");
  if (!opportunity.nextReviewAt) failures.push("next review date");
  if (opportunity.sourceReliability !== "healthy")
    failures.push("healthy source");
  if (opportunity.classificationNeedsReview)
    failures.push("classification review");
  if (failures.length)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Cannot publish until these requirements are met: ${failures.join(", ")}`,
    });
}

export const adminRouter = router({
  runtimeDiagnostics: adminProcedure.query(async () => {
    try {
      const [sources, runs] = await Promise.all([
        listSources(),
        listLatestSyncRunsBySource(),
      ]);
      return buildRuntimeDiagnostics(
        {
          projectRef: process.env.SUPABASE_PROJECT_REF,
          supabaseUrl: ENV.supabaseUrl,
        },
        sources,
        runs
      );
    } catch {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: "Runtime diagnostics are temporarily unavailable.",
      });
    }
  }),
  dashboard: adminProcedure.query(() => getAdminDashboard()),
  opportunities: router({
    list: adminProcedure
      .input(
        z
          .object({
            status: status.optional(),
            search: z.string().trim().max(120).optional(),
            page: z.number().int().min(1).default(1),
            pageSize: z.number().int().min(1).max(100).default(25),
          })
          .optional()
      )
      .query(({ input }) => listAdminOpportunities(input ?? {})),
    get: adminProcedure
      .input(z.object({ id: z.string().uuid() }))
      .query(({ input }) => getAdminOpportunity(input.id)),
    verificationHistory: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          limit: z.number().int().min(1).max(200).default(100),
        })
      )
      .query(({ input }) => listVerificationHistory(input.id, input.limit)),
    createDraft: adminProcedure
      .input(opportunityFields)
      .mutation(({ ctx, input }) => {
        const { values, organisationId } = toDbInput(input);
        return createDraft(ctx.user.id, values as any, organisationId);
      }),
    updateDraft: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          changes:
            opportunityFieldsSchema
              .partial()
              .superRefine(validateCoordinatePair),
        })
      )
      .mutation(({ ctx, input }) => {
        const { values, organisationId } = toDbInput(
          input.changes as z.infer<typeof opportunityFields>
        );
        return updateDraft(
          ctx.user.id,
          input.id,
          values as any,
          organisationId
        );
      }),
    submitForReview: adminProcedure
      .input(z.object({ id: z.string().uuid() }))
      .mutation(({ ctx, input }) =>
        transitionOpportunity(ctx.user.id, input.id, "pending_review")
      ),
    verify: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          evidence: z.string().trim().min(20).max(10000),
          nextReviewAt: z.coerce.date(),
        })
      )
      .mutation(({ ctx, input }) =>
        verifyOpportunity(
          ctx.user.id,
          input.id,
          input.evidence,
          input.nextReviewAt
        )
      ),
    approveAndPublish: adminProcedure
      .input(z.object({ id: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        try {
          return await transitionOpportunity(
            ctx.user.id,
            input.id,
            "published"
          );
        } catch (error) {
          if (error instanceof PublicationValidationError) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: error.message,
            });
          }
          throw error;
        }
      }),
    returnForChanges: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          reason: z.string().trim().min(1).max(2000),
        })
      )
      .mutation(({ ctx, input }) =>
        transitionOpportunity(ctx.user.id, input.id, "draft", {
          reason: input.reason,
        })
      ),
    pause: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          reason: z.string().trim().min(1).max(2000),
        })
      )
      .mutation(({ ctx, input }) =>
        transitionOpportunity(ctx.user.id, input.id, "paused", {
          reason: input.reason,
        })
      ),
    reactivateForReview: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          reason: z.string().trim().min(1).max(2000),
        })
      )
      .mutation(({ ctx, input }) =>
        transitionOpportunity(ctx.user.id, input.id, "pending_review", {
          reason: input.reason,
        })
      ),
    close: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          reason: z.string().trim().min(1).max(2000),
        })
      )
      .mutation(({ ctx, input }) =>
        transitionOpportunity(ctx.user.id, input.id, "closed", {
          reason: input.reason,
        })
      ),
    suppressForTakedown: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          reason: z.string().trim().min(1).max(2000),
        })
      )
      .mutation(({ ctx, input }) =>
        suppressOpportunityForTakedown(ctx.user.id, input.id, input.reason)
      ),
    expireDue: adminProcedure.mutation(({ ctx }) =>
      expireDueOpportunities(ctx.user.id)
    ),
  }),
  sources: router({
    list: adminProcedure.query(() => listSources()),
    connectors: adminProcedure.query(() =>
      listConnectors().map(
        ({ createConnector: _createConnector, ...metadata }) => metadata
      )
    ),
    syncRuns: adminProcedure
      .input(
        z
          .object({
            sourceId: z.string().uuid().optional(),
            limit: z.number().int().min(1).max(200).default(100),
          })
          .optional()
      )
      .query(({ input }) => listSyncRuns(input?.sourceId, input?.limit ?? 100)),
    syncRun: adminProcedure
      .input(z.object({ id: z.string().uuid() }))
      .query(({ input }) => getSyncRun(input.id)),
    sync: adminProcedure
      .input(
        z
          .object({
            sourceId: z.string().uuid().optional(),
            maxPages: z.number().int().min(1).max(1000).default(100),
            pageSize: z.number().int().min(1).max(100).default(50),
          })
          .optional()
      )
      .mutation(({ ctx, input }) =>
        syncActiveOpportunitySources({
          ...(input ?? {}),
          initiatedBy: ctx.user.id,
        })
      ),
    onboard: adminProcedure
      .input(
        z.object({
          name: z.string().trim().min(1).max(255),
          provider: z.enum(["ashby", "greenhouse", "lever", "workopia"]),
          boardName: z.string().trim().min(1).max(255).optional(),
          rightsHolderName: z.string().trim().min(2).max(255),
          permissionEvidenceReference: z
            .string()
            .trim()
            .min(8)
            .max(10000)
            .refine(
              isPermissionEvidenceReference,
              "Use an HTTPS evidence link or a file path"
            ),
          permissionGrantedAt: z.coerce.date().refine(date => !Number.isNaN(date.getTime()) && date <= new Date(), "Grant date must be a valid date no later than today"),
          approvedCanonicalDomains: z
            .array(domainName)
            .min(1)
            .max(50),
          approvedApplicationDomains: z
            .array(domainName)
            .min(1)
            .max(50),
          officialUrl: z.string().url().max(512).refine(value => new URL(value).protocol === "https:", "Official URL must use HTTPS").optional(),
        })
      )
      .mutation(({ ctx, input }) => {
        if (
          ["ashby", "greenhouse", "lever"].includes(input.provider) &&
          !input.boardName
        )
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "A provider board/company identifier is required per source.",
          });
        if (
          input.provider === "workopia" &&
          !input.permissionEvidenceReference.trim()
        )
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Workopia requires rights-holder evidence.",
          });
        const connectorConfig =
          input.provider === "ashby"
            ? { boardName: input.boardName }
            : input.provider === "greenhouse"
              ? { boardToken: input.boardName }
              : input.provider === "lever"
                ? { company: input.boardName }
                : null;
        return createSource(ctx.user.id, {
          name: input.name,
          type: "api",
          connectorId: input.provider,
          connectorConfig,
          officialUrl: input.officialUrl ?? null,
          rightsHolderName: input.rightsHolderName,
          permissionEvidenceReference: input.permissionEvidenceReference,
          permissionGrantedAt: input.permissionGrantedAt,
          republishingPermissionEvidence: input.permissionEvidenceReference,
          approvedDomains: input.approvedCanonicalDomains,
          approvedRecruitmentProviderDomains: input.approvedApplicationDomains,
          autoPublishEnabled: false,
          isActive: false,
          reliabilityStatus: "unknown",
          manualOnly: input.provider === "workopia",
        } as any);
      }),
    activate: adminProcedure
      .input(z.object({ id: z.string().uuid() }))
      .mutation(async ({ ctx, input }) => {
        const source = await getSource(input.id);
        if (!source)
          throw new TRPCError({ code: "NOT_FOUND", message: "Source not found" });
        if (source.connectorId === "workopia" && source.manualOnly !== true)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Workopia sources must be manual-only before activation.",
          });
        try {
          validateConnectorSourceConfig(source.connectorId, source.connectorConfig);
        } catch (error) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: error instanceof Error ? error.message : "Invalid connector configuration.",
          });
        }
        return activateSource(ctx.user.id, input.id);
      }),
    dryRun: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          maxPages: z.number().int().min(1).max(20).default(20),
          pageSize: z.number().int().min(1).max(50).default(50),
        })
      )
      .mutation(async ({ input }) => {
        const source = await getSource(input.id);
        if (!source)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Source not found",
          });
        return dryRunOpportunitySource(source, input);
      }),
    create: adminProcedure.input(sourceFields).mutation(({ ctx, input }) => {
      if (input.type === "manual" && input.connectorId)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Manual sources cannot have an automated connector.",
        });
      if (input.connectorId === "workopia" && input.manualOnly === false)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Workopia sources must be manual-only.",
        });
      if (input.isActive)
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "New sources must be activated through sources.activate.",
        });
      return createSource(ctx.user.id, {
        ...input,
        manualOnly:
          input.manualOnly ?? (input.type === "manual" || !input.connectorId),
      } as any);
    }),
    update: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          changes: nonEmptyChanges(sourceChanges),
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (input.changes.isActive === true)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Use sources.activate to activate a source.",
          });
        if (input.changes.type === "manual" && input.changes.connectorId)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Manual sources cannot have an automated connector.",
          });
        if (
          input.changes.connectorId === "workopia" &&
          input.changes.manualOnly === false
        )
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Workopia sources must be manual-only.",
          });
        const before = await getSource(input.id);
        if (!before)
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Source not found",
          });
        const resultingType = input.changes.type ?? before.type;
        const resultingConnectorId =
          input.changes.connectorId === undefined
            ? before.connectorId
            : input.changes.connectorId;
        const resultingManualOnly =
          input.changes.manualOnly ??
          (input.changes.type !== undefined ||
          input.changes.connectorId !== undefined
            ? resultingType === "manual" || resultingConnectorId == null
            : before.manualOnly);
        if (resultingType === "manual" && resultingConnectorId)
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Manual sources cannot have an automated connector.",
          });
        const repairingLegacyWorkopia =
          before.connectorId === "workopia" &&
          input.changes.isActive === false &&
          resultingManualOnly !== true;
        if (
          resultingConnectorId === "workopia" &&
          resultingManualOnly !== true &&
          !repairingLegacyWorkopia
        )
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Workopia sources must be manual-only.",
          });
        return updateSource(ctx.user.id, input.id, {
          ...input.changes,
          ...(repairingLegacyWorkopia ? { manualOnly: true } : {}),
        } as any);
      }),
  }),
  organisations: router({
    list: adminProcedure.query(() => listOrganisations()),
    create: adminProcedure
      .input(organisationFields)
      .mutation(({ ctx, input }) =>
        createOrganisation(ctx.user.id, input as any)
      ),
    update: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          changes: nonEmptyChanges(organisationChanges),
        })
      )
      .mutation(({ ctx, input }) =>
        updateOrganisation(ctx.user.id, input.id, input.changes as any)
      ),
  }),
  audit: router({
    list: adminProcedure
      .input(
        z
          .object({ limit: z.number().int().min(1).max(200).default(100) })
          .optional()
      )
      .query(({ input }) => listAuditLogs(input?.limit ?? 100)),
  }),
});

export type AdminRouter = typeof adminRouter;
