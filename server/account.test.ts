import { beforeEach, describe, expect, it, vi } from "vitest";
import { accountRouter } from "./routers/account";
import { makeContext } from "./_tests/helpers/context";
import { STUDENT_A, STUDENT_B } from "./_tests/helpers/fixtures";

const mocks = vi.hoisted(() => ({ getAccountDataExport: vi.fn() }));
vi.mock("./db/account", () => mocks);
beforeEach(() => vi.clearAllMocks());

describe("account data export", () => {
  it("uses the authenticated owner even if a caller supplies another id", async () => {
    const payload = {
      format: "empower18-account-export",
      version: 1,
      generatedAt: "2026-12-12T00:00:00.000Z",
      scope: "Application-managed account data.",
      profile: [{ displayName: "Student A" }],
      studentProfile: [],
      savedOpportunities: [],
      applications: [],
      cvDocuments: [],
      pathwayPlans: [],
      mentoringRequests: [],
      notificationPreferences: [],
      notifications: [],
      resumeMetadata: [],
    };
    mocks.getAccountDataExport.mockResolvedValue(payload);
    const caller = accountRouter.createCaller(makeContext(STUDENT_A));
    await expect(caller.exportData({ userId: STUDENT_B.id } as never)).resolves.toEqual(payload);
    expect(mocks.getAccountDataExport).toHaveBeenCalledOnce();
    expect(mocks.getAccountDataExport).toHaveBeenCalledWith(STUDENT_A.id);
    expect(mocks.getAccountDataExport).not.toHaveBeenCalledWith(STUDENT_B.id);
  });

  it("denies unauthenticated callers", async () => {
    const caller = accountRouter.createCaller(makeContext(null));
    await expect(caller.exportData()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(mocks.getAccountDataExport).not.toHaveBeenCalled();
  });
});
