import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, studentProcedure } from "../_core/trpc";
import { dateKinds } from "../../shared/tracker-dates";
import {
  deleteTrackerDate,
  listTrackerDates,
  saveTrackerDate,
} from "../db/tracker-dates";
import {
  APPLICATION_STAGES,
  createApplication,
  createApplicationTask,
  listApplicationEvents,
  listApplications,
  listApplicationTasks,
  setApplicationTaskComplete,
  updateApplicationNotes,
  updateApplicationStage,
} from "../db/applications";

const applicationIdInput = z.object({ applicationId: z.string().uuid() });

export const trackerDateInput = applicationIdInput
  .extend({
    id: z.uuid().optional(),
    kind: z.enum(dateKinds),
    label: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[^\p{Cc}]+$/u)
      .nullable(),
    day: z.iso.date().refine(day => !day.startsWith("0000")),
    clock: z.iso.time({ precision: -1 }).nullable(),
  })
  .refine(input => (input.kind === "custom") === (input.label !== null), {
    message: "Only custom dates require a label.",
  });

function databaseError(error: unknown): never {
  if (error instanceof Error && error.message === "Application not found") {
    throw new TRPCError({ code: "NOT_FOUND", message: error.message });
  }
  if (error instanceof Error && error.message.includes("no longer available")) {
    throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
  }
  throw error;
}

export const applicationsRouter = router({
  dates: router({
    list: studentProcedure.query(({ ctx }) =>
      listTrackerDates(ctx.user.id, "all")
    ),
    upcoming: studentProcedure.query(({ ctx }) =>
      listTrackerDates(ctx.user.id, "upcoming")
    ),
    save: studentProcedure
      .input(trackerDateInput)
      .mutation(({ ctx, input }) =>
        saveTrackerDate(ctx.user.id, input).catch(databaseError)
      ),
    remove: studentProcedure
      .input(z.object({ id: z.uuid() }))
      .mutation(({ ctx, input }) =>
        deleteTrackerDate(ctx.user.id, input.id).catch(databaseError)
      ),
  }),
  list: studentProcedure.query(({ ctx }) => listApplications(ctx.user.id)),
  create: studentProcedure
    .input(z.object({ opportunityId: z.string().uuid() }))
    .mutation(({ ctx, input }) =>
      createApplication(ctx.user.id, input.opportunityId).catch(databaseError)
    ),
  updateStage: studentProcedure
    .input(
      applicationIdInput.extend({
        stage: z.enum(APPLICATION_STAGES),
        reason: z.string().trim().max(2000).optional(),
      })
    )
    .mutation(({ ctx, input }) =>
      updateApplicationStage(
        ctx.user.id,
        input.applicationId,
        input.stage,
        input.reason
      ).catch(databaseError)
    ),
  updateNotes: studentProcedure
    .input(
      applicationIdInput.extend({
        notes: z.string().trim().max(5000).nullable(),
      })
    )
    .mutation(({ ctx, input }) =>
      updateApplicationNotes(
        ctx.user.id,
        input.applicationId,
        input.notes
      ).catch(databaseError)
    ),
  events: studentProcedure
    .input(applicationIdInput)
    .query(({ ctx, input }) =>
      listApplicationEvents(ctx.user.id, input.applicationId).catch(
        databaseError
      )
    ),
  tasks: router({
    list: studentProcedure
      .input(applicationIdInput)
      .query(({ ctx, input }) =>
        listApplicationTasks(ctx.user.id, input.applicationId).catch(
          databaseError
        )
      ),
    create: studentProcedure
      .input(
        applicationIdInput.extend({
          title: z.string().trim().min(1).max(255),
          dueAt: z.coerce.date().nullable().optional(),
        })
      )
      .mutation(({ ctx, input }) =>
        createApplicationTask(
          ctx.user.id,
          input.applicationId,
          input.title,
          input.dueAt
        ).catch(databaseError)
      ),
    setComplete: studentProcedure
      .input(
        applicationIdInput.extend({
          taskId: z.string().uuid(),
          isCompleted: z.boolean(),
        })
      )
      .mutation(({ ctx, input }) =>
        setApplicationTaskComplete(
          ctx.user.id,
          input.applicationId,
          input.taskId,
          input.isCompleted
        ).catch(databaseError)
      ),
  }),
});

export type ApplicationsRouter = typeof applicationsRouter;
