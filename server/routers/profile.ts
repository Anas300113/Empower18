import { z } from "zod";
import {
  publicProcedure,
  protectedProcedure,
  studentProcedure,
  router,
} from "../_core/trpc";
import {
  getFullProfile,
  upsertProfile,
  saveOnboarding,
  ensureStudentRole,
} from "../db/profile";
import { onboardingInputSchema } from "../../shared/onboarding";
import {
  getDisplayPreferences,
  importDisplayPreferences,
  updateDisplayPreference,
} from "../db/display-preferences";

export const profileRouter = router({
  displayPreferences: protectedProcedure.query(({ ctx }) =>
    getDisplayPreferences(ctx.user.id)
  ),
  importDisplayPreferences: protectedProcedure
    .input(z.strictObject({ calmMode: z.boolean(), largeText: z.boolean() }))
    .mutation(({ ctx, input }) => importDisplayPreferences(ctx.user.id, input)),
  updateDisplayPreference: protectedProcedure
    .input(z.strictObject({ key: z.enum(["calmMode", "largeText"]), value: z.boolean() }))
    .mutation(({ ctx, input }) => updateDisplayPreference(ctx.user.id, input.key, input.value)),
  /**
   * Get the current user's full profile (profile + student profile + roles).
   */
  me: publicProcedure.query(async ({ ctx }) => {
    if (!ctx.user) {
      return { profile: null, studentProfile: null, roles: [] };
    }

    // Ensure the student role exists for authenticated users.
    await ensureStudentRole(ctx.user.id);

    return getFullProfile(ctx.user.id);
  }),

  /**
   * Update the current user's core profile.
   */
  update: studentProcedure
    .input(
      z.object({
        displayName: z.string().min(1).max(120).optional().nullable(),
        timezone: z.string().min(1).max(64).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.user?.id;
      if (!userId) {
        throw new Error("User not authenticated");
      }
      const profile = await upsertProfile(userId, {
        displayName: input.displayName,
        timezone: input.timezone,
      });
      return { profile };
    }),

  /**
   * Submit onboarding data (student profile).
   * Can be called multiple times; data is merged/upserted.
   */
  onboarding: studentProcedure
    .input(onboardingInputSchema)
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.user?.id;
      if (!userId) {
        throw new Error("User not authenticated");
      }
      return saveOnboarding(userId, input);
    }),
});

export type ProfileRouter = typeof profileRouter;
