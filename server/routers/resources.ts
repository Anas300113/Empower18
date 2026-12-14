import { z } from "zod";
import {
  adminProcedure,
  publicProcedure,
  router,
  studentProcedure,
} from "../_core/trpc";
import {
  createResource,
  listAllResources,
  listPathwayPlans,
  listPublishedResources,
  updateResource,
  upsertPathwayPlan,
} from "../db/resources";
import {
  getNotificationPreferences,
  listNotifications,
  markNotificationRead,
  updateNotificationPreferences,
} from "../db/notifications";
import {
  createMentoringRequest,
  listMentoringRequests,
  reviewMentoringRequest,
} from "../db/mentoring";

const kind = z.enum(["career", "learning", "support"]);
const httpsUrl = z.string().url().max(1024).refine(value => new URL(value).protocol === "https:", "Only HTTPS links are allowed");
const resourceFields = z.object({
  kind,
  title: z.string().trim().min(1).max(255),
  summary: z.string().trim().min(1).max(5000),
  organisation: z.string().trim().max(255).nullable().optional(),
  officialUrl: httpsUrl,
  sourceUrl: httpsUrl,
  eligibility: z.string().trim().max(2000).nullable().optional(),
  location: z.string().trim().max(255).nullable().optional(),
  route: z.string().trim().max(64).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  isPublished: z.boolean().default(false),
  reviewedAt: z.coerce.date().nullable().optional(),
  reviewDueAt: z.coerce.date().nullable().optional(),
});

export const resourcesRouter = router({
  list: publicProcedure
    .input(z.object({ kind }))
    .query(({ input }) => listPublishedResources(input.kind)),
  pathway: router({
    list: studentProcedure.query(({ ctx }) => listPathwayPlans(ctx.user.id)),
    save: studentProcedure
      .input(
        z.object({
          id: z.string().uuid().optional(),
          title: z.string().trim().min(1).max(255),
          route: z.string().trim().max(64).nullable().optional(),
          goal: z.string().trim().max(2000).nullable().optional(),
          steps: z
            .array(
              z.object({
                title: z.string().trim().min(1).max(255),
                done: z.boolean().default(false),
              })
            )
            .max(50)
            .default([]),
        })
      )
      .mutation(({ ctx, input }) => upsertPathwayPlan(ctx.user.id, input)),
  }),
  admin: router({
    list: adminProcedure.query(() => listAllResources()),
    create: adminProcedure.input(resourceFields).mutation(({ ctx, input }) =>
      createResource({
        ...input,
        reviewedBy: input.isPublished ? ctx.user.id : null,
      })
    ),
    update: adminProcedure
      .input(
        z.object({ id: z.string().uuid(), changes: resourceFields.partial() })
      )
      .mutation(({ ctx, input }) =>
        updateResource(input.id, {
          ...input.changes,
          reviewedBy: input.changes.isPublished ? ctx.user.id : undefined,
        })
      ),
  }),
});

export const notificationsRouter = router({
  list: studentProcedure.query(({ ctx }) => listNotifications(ctx.user.id)),
  markRead: studentProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(({ ctx, input }) => markNotificationRead(ctx.user.id, input.id)),
  preferences: studentProcedure.query(({ ctx }) =>
    getNotificationPreferences(ctx.user.id)
  ),
  updatePreferences: studentProcedure
    .input(
      z.object({
        emailEnabled: z.literal(false).optional(),
        inAppEnabled: z.boolean().optional(),
        deadlineReminders: z.boolean().optional(),
        newOpportunities: z.boolean().optional(),
        opportunityGoLiveOptIn: z.boolean().optional(),
      })
    )
    .mutation(({ ctx, input }) =>
      updateNotificationPreferences(ctx.user.id, input)
    ),
});

export const mentoringRouter = router({
  list: studentProcedure.query(({ ctx }) => listMentoringRequests(ctx.user.id)),
  request: studentProcedure
    .input(
      z.object({
        requestType: z.enum([
          "group_event",
          "career_advice",
          "support_referral",
        ]),
        message: z.string().trim().min(10).max(3000),
      })
    )
    .mutation(({ ctx, input }) => createMentoringRequest(ctx.user.id, input)),
  admin: router({
    list: adminProcedure.query(() => listMentoringRequests()),
    review: adminProcedure
      .input(
        z.object({
          id: z.string().uuid(),
          status: z.enum(["approved", "declined"]),
          reason: z.string().trim().min(10).max(2000),
        })
      )
      .mutation(({ ctx, input }) =>
        reviewMentoringRequest(
          ctx.user.id,
          input.id,
          input.status,
          input.reason
        )
      ),
  }),
});
