import { checkGuestSearch } from "../_core/guestSearch";
import { publicJobPosting } from "@shared/seo";
import type { Opportunity } from "../../drizzle/schema";
import { z } from "zod";
import { publicProcedure, router, studentProcedure } from "../_core/trpc";
import {
  getPublicCatalogueSummary,
  getPublishedOpportunity,
  getRelatedPublishedOpportunities,
  isOpportunitySaved,
  listPublishedOpportunities,
  listSavedOpportunities,
  saveOpportunity,
  unsaveOpportunity,
  OPPORTUNITY_CATEGORIES,
  OPPORTUNITY_ROUTES,
  WARWICKSHIRE_DISTRICTS,
} from "../db/opportunities";
import { getStudentProfileByUserId } from "../db/profile";
import { isRealOnboardingDistrict } from "@shared/onboarding";

const opportunityType = z.enum(["apprenticeship", "internship", "traineeship", "part_time", "full_time", "volunteering", "work_experience"]);
const listInput = z.object({
  search: z.string().trim().max(120).optional(),
  district: z.enum(WARWICKSHIRE_DISTRICTS).optional(),
  area: z.enum(["near_me", "west_midlands", "uk", "remote"]).optional(),
  type: opportunityType.optional(),
  category: z.string().trim().max(64).optional(),
  minAge: z.number().int().min(13).max(100).optional(),
  maxAge: z.number().int().min(13).max(100).optional(),
  route: z.enum(OPPORTUNITY_ROUTES).optional(),
  deliveryMethod: z.string().trim().max(32).optional(),
  remoteEligible: z.boolean().optional(),
  closingBefore: z.coerce.date().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(20),
  sort: z.enum(["closing_soonest", "newest", "title", "travel"]).default("closing_soonest"),
});

function publicListing(row: Opportunity & {
  organisationName: string | null;
  organisationWebsite: string | null;
  sourceName: string | null;
  sourceOfficialUrl: string | null;
  sourceLastChecked: Date | null;
}) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    summary: row.summary,
    type: row.type,
    category: row.category,
    route: row.route,
    location: row.location,
    district: row.district,
    townCity: row.townCity,
    region: row.region,
    countryCode: row.countryCode,
    deliveryMethod: row.deliveryMethod,
    isRemoteEligible: row.isRemoteEligible,
    minAge: row.minAge,
    maxAge: row.maxAge,
    educationRequirements: row.educationRequirements,
    qualificationRequirements: row.qualificationRequirements,
    requiredSkills: row.requiredSkills,
    salaryMin: row.salaryMin,
    salaryMax: row.salaryMax,
    compensationText: row.compensationText,
    applicationOpensAt: row.applicationOpensAt,
    applicationDeadlineAt: row.applicationDeadlineAt,
    startDateAt: row.startDateAt,
    expiresAt: row.expiresAt,
    externalApplicationUrl: row.externalApplicationUrl,
    applicationInstructions: row.applicationInstructions,
    canonicalUrl: row.canonicalUrl,
    verifiedAt: row.verifiedAt,
    publishedAt: row.publishedAt,
    organisationName: row.organisationName,
    organisationWebsite: row.organisationWebsite,
    sourceName: row.sourceName,
    sourceOfficialUrl: row.sourceOfficialUrl,
    sourceLastChecked: row.sourceLastChecked,
  };
}

export const opportunitiesRouter = router({
  summary: publicProcedure.query(() => getPublicCatalogueSummary()),
  list: publicProcedure.use(({ ctx, next }) => {
    checkGuestSearch(ctx);
    return next();
  }).input(listInput.optional()).query(async ({ ctx, input }) => {
    const student = ctx.user ? await getStudentProfileByUserId(ctx.user.id) : null;
    const travelPreference =
      student?.travelDistancePreference === "nearby" ||
      student?.travelDistancePreference === "regional" ||
      student?.travelDistancePreference === "anywhere"
        ? student.travelDistancePreference
        : null;
    const result = await listPublishedOpportunities({
      ...input,
      homeDistrict: isRealOnboardingDistrict(student?.district)
        ? student!.district!
        : undefined,
      travelDistancePreference: travelPreference,
      happyToRelocate: student?.happyToRelocate ?? false,
    });
    return { ...result, items: result.items.map(publicListing) };
  }),
  matches: studentProcedure.query(async ({ ctx }) => {
    const studentProfile = await getStudentProfileByUserId(ctx.user.id);
    const selectedRoutes = (studentProfile?.routesOfInterest ?? []).filter(
      route => (OPPORTUNITY_ROUTES as readonly string[]).includes(route)
    );
    const matches = await listPublishedOpportunities({
      routes: selectedRoutes.length ? selectedRoutes : undefined,
      page: 1,
      pageSize: 4,
      sort: "closing_soonest",
    });
    return { ...matches, hasPreferences: selectedRoutes.length > 0 };
  }),
  getById: publicProcedure.input(z.object({ id: z.string().uuid() })).query(async ({ input }) => {
    const row = await getPublishedOpportunity(input.id);
    return row ? { ...publicListing(row), jobPosting: publicJobPosting(row) } : null;
  }),
  filters: publicProcedure.query(() => ({ districts: [...WARWICKSHIRE_DISTRICTS], routes: [...OPPORTUNITY_ROUTES], categories: [...OPPORTUNITY_CATEGORIES], types: opportunityType.options })),
  related: publicProcedure.input(z.object({ id: z.string().uuid() })).query(async ({ input }) => {
    const rows = await getRelatedPublishedOpportunities(input.id);
    return rows.map(publicListing);
  }),
  savedList: studentProcedure.query(({ ctx }) => listSavedOpportunities(ctx.user.id)),
  save: studentProcedure.input(z.object({ opportunityId: z.string().uuid() })).mutation(({ ctx, input }) => saveOpportunity(ctx.user.id, input.opportunityId)),
  unsave: studentProcedure.input(z.object({ opportunityId: z.string().uuid() })).mutation(({ ctx, input }) => unsaveOpportunity(ctx.user.id, input.opportunityId)),
  isSaved: studentProcedure.input(z.object({ opportunityId: z.string().uuid() })).query(({ ctx, input }) => isOpportunitySaved(ctx.user.id, input.opportunityId)),
});

export type OpportunitiesRouter = typeof opportunitiesRouter;
