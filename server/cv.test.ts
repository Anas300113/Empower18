import { describe, expect, it, vi } from "vitest";
import { createEmptyCvDocument } from "@shared/cv";
import { cvRouter } from "./routers/cv";
import { makeContext } from "./_tests/helpers/context";
import { STUDENT_A } from "./_tests/helpers/fixtures";

const mocks = vi.hoisted(() => ({
  listCvDocuments: vi.fn(),
  getCvDocument: vi.fn(),
  createCvDocument: vi.fn(),
  updateCvDocument: vi.fn(),
  deleteCvDocument: vi.fn(),
}));

vi.mock("./db/cv", () => mocks);

describe("CV persistence and ownership", () => {
  it("creates and updates a CV for the authenticated student", async () => {
    const input = createEmptyCvDocument("Student A");
    const created = { id: "cv-1", userId: STUDENT_A.id, ...input };
    mocks.createCvDocument.mockResolvedValue(created);
    mocks.updateCvDocument.mockResolvedValue({
      ...created,
      title: "Applications CV",
    });

    const caller = cvRouter.createCaller(makeContext(STUDENT_A));
    await expect(caller.create(input)).resolves.toEqual(created);
    await expect(
      caller.update({
        id: "11111111-1111-4111-8111-111111111111",
        ...input,
        title: "Applications CV",
      })
    ).resolves.toEqual({ ...created, title: "Applications CV" });

    expect(mocks.createCvDocument).toHaveBeenCalledWith(STUDENT_A.id, input);
    expect(mocks.updateCvDocument).toHaveBeenCalledWith(
      STUDENT_A.id,
      "11111111-1111-4111-8111-111111111111",
      { ...input, title: "Applications CV" }
    );
  });

  it("does not expose another student's CV when the data layer reports a miss", async () => {
    mocks.getCvDocument.mockResolvedValue(null);
    const caller = cvRouter.createCaller(makeContext(STUDENT_A));
    await expect(
      caller.get({ id: "22222222-2222-4222-8222-222222222222" })
    ).resolves.toBeNull();
    expect(mocks.getCvDocument).toHaveBeenCalledWith(
      STUDENT_A.id,
      "22222222-2222-4222-8222-222222222222"
    );
  });

  it("maps update misses to a not-found response", async () => {
    mocks.updateCvDocument.mockRejectedValue(
      new Error("CV document not found")
    );
    const caller = cvRouter.createCaller(makeContext(STUDENT_A));
    await expect(
      caller.update({
        id: "33333333-3333-4333-8333-333333333333",
        ...createEmptyCvDocument(),
      })
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
