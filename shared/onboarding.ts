import { z } from "zod";

export const ONBOARDING_DISTRICTS = [
  "North Warwickshire",
  "Nuneaton & Bedworth",
  "Rugby",
  "Warwick",
  "Stratford-on-Avon",
  "Outside Warwickshire",
  "Prefer not to say",
] as const;

export const ONBOARDING_DISTRICT_SENTINELS = [
  "Outside Warwickshire",
  "Prefer not to say",
] as const;

export function isRealOnboardingDistrict(
  district: string | null | undefined
): boolean {
  return Boolean(
    district &&
      (ONBOARDING_DISTRICTS as readonly string[]).includes(district) &&
      !(ONBOARDING_DISTRICT_SENTINELS as readonly string[]).includes(district)
  );
}

export const ONBOARDING_INTERESTS = [
  "People & care",
  "Technology",
  "Making & design",
  "Business",
  "Nature & environment",
  "Creative work",
  "Public service",
  "Not sure yet",
] as const;

export const ONBOARDING_ROUTES = [
  "Apprenticeship",
  "University",
  "T Level",
  "Work experience",
  "Employment",
  "Skills & support",
] as const;

export const onboardingInputSchema = z
  .object({
    displayName: z.string().trim().min(2).max(120),
    ageBand: z.enum(["16–17", "18+", "Prefer not to say"]),
    district: z.enum(ONBOARDING_DISTRICTS),
    interests: z.array(z.enum(ONBOARDING_INTERESTS)).min(1).max(8),
    routesOfInterest: z.array(z.enum(ONBOARDING_ROUTES)).min(1).max(6),
    travelDistancePreference: z.enum(["nearby", "regional", "anywhere"]).nullable().default(null),
    happyToRelocate: z.boolean().default(false),
  })
  .strict();

export type OnboardingInput = z.infer<typeof onboardingInputSchema>;
