import { describe, expect, it } from "vitest";
import { opportunityLocationLabel } from "./location-label";

describe("opportunityLocationLabel", () => {
  it("uses the supplied town/city, region, and country", () => {
    expect(
      opportunityLocationLabel({
        townCity: "  Birmingham ",
        district: "Birmingham",
        location: "Birmingham, England",
        region: "West Midlands",
        countryCode: "gb",
      })
    ).toBe("Birmingham · West Midlands · United Kingdom");
  });

  it("falls back to the district and identifies a UK-wide location", () => {
    expect(
      opportunityLocationLabel({ district: "Rugby", countryCode: "GB" })
    ).toBe("Rugby · United Kingdom");
  });

  it("includes explicit remote eligibility without inventing a distance", () => {
    expect(
      opportunityLocationLabel({
        location: "Leeds",
        countryCode: "GB",
        isRemoteEligible: true,
      })
    ).toBe("Leeds · United Kingdom · Remote eligible");
  });

  it("does not invent country, mileage, or locality when source data is absent", () => {
    expect(opportunityLocationLabel({})).toBe("Location not supplied");
    expect(opportunityLocationLabel({ location: "London" })).toBe("London");
  });

  it("labels a supplied non-UK classification without calling it UK-local", () => {
    expect(
      opportunityLocationLabel({
        townCity: "New York",
        countryCode: "US",
        isRemoteEligible: true,
      })
    ).toBe("New York · Outside the UK · Remote eligible");
  });
});
