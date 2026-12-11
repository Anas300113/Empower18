import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeContext } from "./_tests/helpers/context";
import { STUDENT_A } from "./_tests/helpers/fixtures";
import { opportunitiesRouter } from "./routers/opportunities";

const mocks = vi.hoisted(() => ({
  getStudentProfileByUserId: vi.fn(),
  listPublishedOpportunities: vi.fn(),
}));

vi.mock("./db/profile", async importOriginal => {
  const original = await importOriginal<typeof import("./db/profile")>();
  return { ...original, getStudentProfileByUserId: mocks.getStudentProfileByUserId };
});

vi.mock("./db/opportunities", async importOriginal => {
  const original = await importOriginal<typeof import("./db/opportunities")>();
  return {
    ...original,
    listPublishedOpportunities: mocks.listPublishedOpportunities,
  };
});

const liveResults = {
  items: [{ id: "listing-1", title: "A live published opportunity" }],
  total: 1,
  page: 1,
  pageSize: 4,
};

describe("authenticated opportunity matches", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getStudentProfileByUserId.mockResolvedValue({
      routesOfInterest: ["Apprenticeship", "Employment", "unknown legacy value"],
    });
    mocks.listPublishedOpportunities.mockResolvedValue(liveResults);
  });

  it("uses only the signed-in student's supported route preferences", async () => {
    const caller = opportunitiesRouter.createCaller(makeContext(STUDENT_A));
    await expect(caller.matches()).resolves.toEqual({
      ...liveResults,
      hasPreferences: true,
    });
    expect(mocks.getStudentProfileByUserId).toHaveBeenCalledWith(STUDENT_A.id);
    expect(mocks.listPublishedOpportunities).toHaveBeenCalledWith({
      routes: ["Apprenticeship", "Employment"],
      page: 1,
      pageSize: 4,
      sort: "closing_soonest",
    });
  });

  it("falls back to the live catalogue, not sample output, when no preferences exist", async () => {
    mocks.getStudentProfileByUserId.mockResolvedValue({ routesOfInterest: [] });
    const caller = opportunitiesRouter.createCaller(makeContext(STUDENT_A));
    await expect(caller.matches()).resolves.toEqual({
      ...liveResults,
      hasPreferences: false,
    });
    expect(mocks.listPublishedOpportunities).toHaveBeenCalledWith({
      routes: undefined,
      page: 1,
      pageSize: 4,
      sort: "closing_soonest",
    });
  });

  it("requires an authenticated student before reading preference or catalogue data", async () => {
    const caller = opportunitiesRouter.createCaller(makeContext(null));
    await expect(caller.matches()).rejects.toThrow();
    expect(mocks.getStudentProfileByUserId).not.toHaveBeenCalled();
    expect(mocks.listPublishedOpportunities).not.toHaveBeenCalled();
  });
});
