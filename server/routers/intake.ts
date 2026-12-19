import { z } from "zod";
import { employerInput, reviewInput, maxCsvBytes } from "../../shared/intake";
import { adminProcedure, publicProcedure, router } from "../_core/trpc";
import { requestClientKey } from "../_core/security";
import { intakeSiteKey, verifySubmission } from "../_core/turnstile";
import {
  submitListing,
  intakeQueue,
  reviewListings,
  rejectSubmission,
} from "../db/listing-intake";

export const intakeRouter = router({
  config: publicProcedure.query(() => ({ siteKey: intakeSiteKey() })),
  submit: publicProcedure
    .input(employerInput)
    .mutation(async ({ ctx, input }) => {
      await verifySubmission(input.token, requestClientKey(ctx.req));
      return submitListing(input.listing, input.contactEmail);
    }),
  queue: adminProcedure.query(() => intakeQueue()),
  reject: adminProcedure
    .input(
      z.strictObject({
        id: z.uuid(),
        reason: z
          .string()
          .trim()
          .min(1)
          .max(1000)
          .refine(value => !value.includes("\0")),
      })
    )
    .mutation(({ ctx, input }) =>
      rejectSubmission(ctx.user.id, input.id, input.reason)
    ),
  verify: adminProcedure
    .input(z.strictObject({ id: z.uuid(), review: reviewInput }))
    .mutation(({ ctx, input }) =>
      reviewListings(ctx.user.id, input.review, { id: input.id })
    ),
  partner: adminProcedure
    .input(
      z.strictObject({
        csv: z.string().min(1).max(maxCsvBytes),
        review: reviewInput,
        previewId: z
          .string()
          .regex(/^[a-f0-9]{64}$/)
          .optional(),
      })
    )
    .mutation(({ ctx, input }) =>
      reviewListings(ctx.user.id, input.review, input)
    ),
});
