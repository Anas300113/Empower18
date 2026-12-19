import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { draftTitle, statementSchema } from "../../shared/ucas";
import { router, studentProcedure } from "../_core/trpc";
import { listDrafts, createDraft, saveDraft, deleteDraft } from "../db/ucas";

const version = z.object({
  id: z.uuid(),
  revision: z.number().int().positive(),
});

function requireCurrent<T>(result: T | null) {
  if (!result)
    throw new TRPCError({
      code: "CONFLICT",
      message: "This draft changed or is no longer available.",
    });
  return result;
}

export const ucasRouter = router({
  list: studentProcedure.query(({ ctx }) => listDrafts(ctx.user.id)),
  create: studentProcedure
    .input(z.object({ title: draftTitle }))
    .mutation(async ({ ctx, input }) => {
      const row = await createDraft(ctx.user.id, input.title);
      if (!row)
        throw new TRPCError({
          code: "CONFLICT",
          message: "You already have three drafts.",
        });
      return row;
    }),
  save: studentProcedure
    .input(version.extend({ content: statementSchema }))
    .mutation(async ({ ctx, input }) =>
      requireCurrent(
        await saveDraft(ctx.user.id, input.id, input.revision, input.content)
      )
    ),
  remove: studentProcedure
    .input(version)
    .mutation(async ({ ctx, input }) =>
      requireCurrent(await deleteDraft(ctx.user.id, input.id, input.revision))
    ),
});
