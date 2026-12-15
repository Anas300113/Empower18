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

  it("uses a recognized Warwickshire district when countryCode is missing", () => {
    expect(hasUkLocationOrRemoteEligibility(null, false, "Warwick")).toBe(true);
  });

  it("does not treat an unknown district as UK classification", () => {
    expect(
      hasUkLocationOrRemoteEligibility(null, false, "Somewhere else")
    ).toBe(false);
  });

  it("rejects a non-UK location and unknown country", () => {
    expect(hasValidUkLocation("US")).toBe(false);
    expect(hasUkLocationOrRemoteEligibility("US", false)).toBe(false);
    expect(hasUkLocationOrRemoteEligibility(null, false)).toBe(false);
    expect(hasValidUkLocation(null)).toBe(false);
  });

  it("accepts a recognized district fallback but not an unknown district", () => {
    expect(hasUkLocationOrRemoteEligibility(null, false, "Rugby")).toBe(true);
    expect(hasUkLocationOrRemoteEligibility(null, false, "London")).toBe(false);
    expect(hasUkLocationOrRemoteEligibility("US", false, "Warwick")).toBe(
      false
    );
  });
});
