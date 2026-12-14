import { beforeEach, describe, expect, it, vi } from "vitest";
import { mentoringRouter, notificationsRouter, resourcesRouter } from "./routers/resources";
import { makeContext } from "./_tests/helpers/context";
import { ADMIN_USER, STUDENT_A } from "./_tests/helpers/fixtures";

const mocks = vi.hoisted(() => ({
  createMentoringRequest: vi.fn(),
  listMentoringRequests: vi.fn(),
  reviewMentoringRequest: vi.fn(),
  createResource: vi.fn(),
  getNotificationPreferences: vi.fn(),
  listAllResources: vi.fn(),
  listPublishedResources: vi.fn(),
  listPathwayPlans: vi.fn(),
  updateResource: vi.fn(),
  updateNotificationPreferences: vi.fn(),
  upsertPathwayPlan: vi.fn(),
}));

vi.mock("./db/mentoring", () => mocks);
vi.mock("./db/resources", () => mocks);
vi.mock("./db/notifications", () => mocks);

beforeEach(() => vi.clearAllMocks());

describe("governed resources and mentoring", () => {
  it("creates a staff-mediated request for the authenticated student", async () => {
    const created = {
      id: "request-1",
      userId: STUDENT_A.id,
      status: "pending",
    };
    mocks.createMentoringRequest.mockResolvedValue(created);
    const caller = mentoringRouter.createCaller(makeContext(STUDENT_A));
    await expect(
      caller.request({
        requestType: "group_event",
        message: "I would like to hear about an approved group event.",
      })
    ).resolves.toEqual(created);
    expect(mocks.createMentoringRequest).toHaveBeenCalledWith(STUDENT_A.id, {
      requestType: "group_event",
      message: "I would like to hear about an approved group event.",
    });
  });

  it("requires a reason when an admin reviews a mentoring request", async () => {
    const caller = mentoringRouter.createCaller(makeContext(ADMIN_USER));
    await expect(
      caller.admin.review({
        id: "11111111-1111-4111-8111-111111111111",
        status: "approved",
        reason: "short",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.reviewMentoringRequest).not.toHaveBeenCalled();
  });

  it("uses the authenticated admin for resource publication", async () => {
    mocks.createResource.mockResolvedValue({ id: "resource-1" });
    const caller = resourcesRouter.createCaller(makeContext(ADMIN_USER));
    await caller.admin.create({
      kind: "learning",
      title: "Official course guide",
      summary: "A source-backed guide.",
      officialUrl: "https://example.com/guide",
      sourceUrl: "https://example.com/source",
      isPublished: true,
      tags: [],
    });
    expect(mocks.createResource).toHaveBeenCalledWith(
      expect.objectContaining({ reviewedBy: ADMIN_USER.id, isPublished: true })
    );
  });

  it("rejects attempts to enable email and only stores false for the signed-in student", async () => {
    const caller = notificationsRouter.createCaller(makeContext(STUDENT_A));
    await expect(caller.updatePreferences({ emailEnabled: true } as never)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.updateNotificationPreferences).not.toHaveBeenCalled();
    mocks.updateNotificationPreferences.mockResolvedValue({ emailEnabled: false });
    await caller.updatePreferences({ emailEnabled: false });
    expect(mocks.updateNotificationPreferences).toHaveBeenCalledWith(STUDENT_A.id, { emailEnabled: false });
  });

  it("returns go-live email opt-in off by default", async () => {
    mocks.getNotificationPreferences.mockResolvedValue({
      emailEnabled: false,
      opportunityGoLiveOptIn: false,
    });
    const caller = notificationsRouter.createCaller(makeContext(STUDENT_A));
    const preferences = await caller.preferences();
    expect(preferences.opportunityGoLiveOptIn).toBe(false);
    expect(preferences.emailEnabled).toBe(false);
  });

  it("persists go-live interest without enabling global email delivery", async () => {
    mocks.updateNotificationPreferences.mockResolvedValue({
      emailEnabled: false,
      opportunityGoLiveOptIn: true,
    });
    const caller = notificationsRouter.createCaller(makeContext(STUDENT_A));
    const preferences = await caller.updatePreferences({ opportunityGoLiveOptIn: true });
    expect(mocks.updateNotificationPreferences).toHaveBeenCalledWith(
      STUDENT_A.id,
      { opportunityGoLiveOptIn: true }
    );
    expect(preferences).toMatchObject({
      emailEnabled: false,
      opportunityGoLiveOptIn: true,
    });
    await expect(caller.updatePreferences({ emailEnabled: true } as never)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("requires authentication to change notification preferences", async () => {
    const caller = notificationsRouter.createCaller(makeContext(null));
    await expect(caller.updatePreferences({ deadlineReminders: false })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(mocks.updateNotificationPreferences).not.toHaveBeenCalled();
  });
});
