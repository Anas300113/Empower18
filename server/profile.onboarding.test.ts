import { beforeEach, describe, expect, it, vi } from "vitest";
import { profileRouter } from "./routers/profile";
import { makeContext } from "./_tests/helpers/context";
import { STUDENT_A } from "./_tests/helpers/fixtures";
import type { OnboardingInput } from "../shared/onboarding";

const mocks = vi.hoisted(() => ({
  getFullProfile: vi.fn(),
  upsertProfile: vi.fn(),
  upsertStudentProfile: vi.fn(),
  saveOnboarding: vi.fn(),
  ensureStudentRole: vi.fn(),
}));

vi.mock("./db/profile", () => mocks);

const completeInput: OnboardingInput = {
  displayName: "Student A",
  ageBand: "16–17",
  district: "Warwick",
  interests: ["Technology"],
  routesOfInterest: ["Apprenticeship"],
  travelDistancePreference: null,
  happyToRelocate: false,
};

describe("student onboarding persistence", () => {
  beforeEach(() => vi.clearAllMocks());

  it("saves the complete onboarding contract once for the authenticated student", async () => {
    const result = {
      profile: {
        id: "profile-1",
        userId: STUDENT_A.id,
        displayName: "Student A",
      },
      studentProfile: {
        id: "student-profile-1",
        userId: STUDENT_A.id,
        ageBand: "16–17",
        district: "Warwick",
        interests: ["Technology"],
        routesOfInterest: ["Apprenticeship"],
        onboardingCompleted: true,
      },
    };
    mocks.saveOnboarding.mockResolvedValue(result);

    const caller = profileRouter.createCaller(makeContext(STUDENT_A));
    await expect(
      caller.onboarding({
        ...completeInput,
        displayName: "  Student A  ",
      })
    ).resolves.toEqual(result);

    expect(mocks.saveOnboarding).toHaveBeenCalledTimes(1);
    expect(mocks.saveOnboarding).toHaveBeenCalledWith(
      STUDENT_A.id,
      completeInput
    );
    expect(mocks.upsertProfile).not.toHaveBeenCalled();
    expect(mocks.upsertStudentProfile).not.toHaveBeenCalled();
  });

  it("rejects unsupported answers and client-supplied ownership fields", async () => {
    const caller = profileRouter.createCaller(makeContext(STUDENT_A));
    await expect(
      caller.onboarding({ ...completeInput, ageBand: "15" } as never)
    ).rejects.toThrow();
    await expect(
      caller.onboarding({
        ...completeInput,
        district: "Somewhere else",
      } as never)
    ).rejects.toThrow();
    await expect(
      caller.onboarding({
        ...completeInput,
        interests: ["Technology", "Unsupported interest"],
      } as never)
    ).rejects.toThrow();
    await expect(
      caller.onboarding({ ...completeInput, userId: "another-user" } as never)
    ).rejects.toThrow();
    expect(mocks.saveOnboarding).not.toHaveBeenCalled();
  });
});
