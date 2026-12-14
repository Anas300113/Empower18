import { describe, expect, it } from "vitest";
import { hasUkLocationOrRemoteEligibility } from "@shared/location-eligibility";
import { hasValidUkLocation } from "@shared/location-eligibility";

describe("deterministic UK location classification", () => {
  it("accepts an explicitly classified non-Warwickshire UK location", () => {
    expect(hasValidUkLocation("GB")).toBe(true);
  });
  it("allows explicitly remote eligibility without a country code", () => {
    expect(hasUkLocationOrRemoteEligibility(null, true)).toBe(true);
  });

  it("rejects a non-UK location and unknown country", () => {
    expect(hasValidUkLocation("US")).toBe(false);
    expect(hasUkLocationOrRemoteEligibility("US", false)).toBe(false);
    expect(hasUkLocationOrRemoteEligibility(null, false)).toBe(false);
    expect(hasValidUkLocation(null)).toBe(false);
  });
});
