import { describe, expect, it } from "vitest";
import {
  MAX_OPPORTUNITY_PAGE,
  OPPORTUNITY_PAGE_SIZE,
  parseOpportunitySearch,
  updateOpportunitySearch,
  type OpportunityFilterOptions,
} from "@shared/opportunity-search";
import { isRealOnboardingDistrict } from "@shared/onboarding";

const options: OpportunityFilterOptions = {
  districts: ["Warwick", "Rugby"],
  routes: ["Apprenticeship", "University"],
  categories: ["Apprenticeship", "Course"],
  types: ["apprenticeship", "internship"],
};

describe("Explore URL state", () => {
  it("does not treat onboarding sentinel choices as real districts", () => {
    expect(isRealOnboardingDistrict("Outside Warwickshire")).toBe(false);
    expect(isRealOnboardingDistrict("Prefer not to say")).toBe(false);
    expect(isRealOnboardingDistrict("Warwick")).toBe(true);
    expect(isRealOnboardingDistrict(undefined)).toBe(false);
  });

  it("parses valid filters and preserves unrelated campaign parameters", () => {
    const parsed = parseOpportunitySearch(
      "?utm_source=school&q=%20engineer%20&route=Apprenticeship&category=Apprenticeship&type=apprenticeship&district=Warwick&sort=newest&page=3",
      options
    );

    expect(parsed.state).toEqual({
      search: "engineer",
      route: "Apprenticeship",
      category: "Apprenticeship",
      type: "apprenticeship",
      district: "Warwick",
      sort: "newest",
      page: 3,
    });
    expect(new URLSearchParams(parsed.normalizedSearch).get("utm_source")).toBe(
      "school"
    );
  });

  it("drops malformed and unknown filter values and uses safe defaults", () => {
    const parsed = parseOpportunitySearch(
      "?q=%20%20&route=Unknown&district=London&category=Fake&type=bad&sort=invalid&page=2.5&extra=kept",
      options
    );

    expect(parsed.state).toMatchObject({
      search: undefined,
      route: undefined,
      district: undefined,
      category: undefined,
      type: undefined,
      sort: "travel",
      page: 1,
    });
    expect(parsed.normalizedSearch).toBe("extra=kept");
  });

  it("trims and bounds search text, resolves repeated managed values, and caps pages", () => {
    const parsed = parseOpportunitySearch(
      `?q=${"x".repeat(150)}&q=second&sort=title&sort=newest&page=${MAX_OPPORTUNITY_PAGE + 1}&page=2`,
      options
    );

    expect(parsed.state.search).toBe("x".repeat(120));
    expect(parsed.state.sort).toBe("title");
    expect(parsed.state.page).toBe(1);
    expect(new URLSearchParams(parsed.normalizedSearch).getAll("q")).toEqual([
      "x".repeat(120),
    ]);
    expect(new URLSearchParams(parsed.normalizedSearch).getAll("page")).toEqual(
      []
    );
  });

  it("preserves valid location area and travel-sort values in the URL", () => {
    const parsed = parseOpportunitySearch(
      "?area=west_midlands&sort=travel&page=2",
      options
    );
    expect(parsed.state.area).toBe("west_midlands");
    expect(parsed.state.sort).toBe("travel");
    expect(new URLSearchParams(parsed.normalizedSearch).get("page")).toBe("2");
  });

  it("drops invalid area filters", () => {
    expect(
      parseOpportunitySearch("?area=London", options).state.area
    ).toBeUndefined();
  });

  it("clears the URL-backed area filter with other filters", () => {
    const cleared = updateOpportunitySearch(
      "area=west_midlands&q=engineer&page=3",
      { area: null, q: null },
      options
    );
    expect(new URLSearchParams(cleared).get("area")).toBeNull();
    expect(new URLSearchParams(cleared).get("page")).toBeNull();
  });

  it("defines a bounded list page size for predictable pagination", () => {
    expect(OPPORTUNITY_PAGE_SIZE).toBe(20);
  });

  it("resets page for filter edits and preserves it for page navigation", () => {
    const filtered = updateOpportunitySearch(
      "q=engineer&page=4&utm_source=school",
      { district: "Rugby" },
      options
    );
    expect(new URLSearchParams(filtered).get("page")).toBeNull();
    expect(new URLSearchParams(filtered).get("district")).toBe("Rugby");
    expect(new URLSearchParams(filtered).get("utm_source")).toBe("school");

    const nextPage = updateOpportunitySearch(filtered, { page: 2 }, options);
    expect(new URLSearchParams(nextPage).get("page")).toBe("2");
  });
});
