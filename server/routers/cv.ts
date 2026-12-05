import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { cvDocumentSchema } from "@shared/cv";
import { router, studentProcedure } from "../_core/trpc";
import {
  createCvDocument,
  deleteCvDocument,
  getCvDocument,
  listCvDocuments,
  updateCvDocument,
} from "../db/cv";

const idInput = z.object({ id: z.string().uuid() });

function mapNotFound(error: unknown): never {
  if (error instanceof Error && error.message === "CV document not found") {
    throw new TRPCError({ code: "NOT_FOUND", message: error.message });
  }
  throw error;
}

export const cvRouter = router({
  list: studentProcedure.query(({ ctx }) => listCvDocuments(ctx.user.id)),
  get: studentProcedure
    .input(idInput)
    .query(({ ctx, input }) => getCvDocument(ctx.user.id, input.id)),
  create: studentProcedure
    .input(cvDocumentSchema)
    .mutation(({ ctx, input }) => createCvDocument(ctx.user.id, input)),
  update: studentProcedure
    .input(idInput.extend(cvDocumentSchema.shape))
    .mutation(({ ctx, input }) => {
      const { id, ...document } = input;
      return updateCvDocument(ctx.user.id, id, document).catch(mapNotFound);
    }),
  delete: studentProcedure
    .input(idInput)
    .mutation(({ ctx, input }) =>
      deleteCvDocument(ctx.user.id, input.id).catch(mapNotFound)
    ),
});

export type CvRouter = typeof cvRouter;
