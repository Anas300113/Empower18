import { describe, expect, it, vi } from "vitest";
import { mentoringRouter, resourcesRouter } from "./routers/resources";
import { makeContext } from "./_tests/helpers/context";
import { ADMIN_USER, STUDENT_A } from "./_tests/helpers/fixtures";

const mocks = vi.hoisted(() => ({
  createMentoringRequest: vi.fn(),
  listMentoringRequests: vi.fn(),
  reviewMentoringRequest: vi.fn(),
  createResource: vi.fn(),
  listAllResources: vi.fn(),
  listPublishedResources: vi.fn(),
  listPathwayPlans: vi.fn(),
  updateResource: vi.fn(),
  upsertPathwayPlan: vi.fn(),
}));

vi.mock("./db/mentoring", () => mocks);
vi.mock("./db/resources", () => mocks);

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
});
