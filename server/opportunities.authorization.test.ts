import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { makeContext } from "./_tests/helpers/context";
import { ADMIN_USER, STUDENT_A } from "./_tests/helpers/fixtures";
import { canTransitionOpportunity } from "./db/opportunities";
import { opportunityFields } from "./routers/admin";

describe("opportunity API authorization", () => {
  it("requires paused opportunities to return to review before publication", () => {
    expect(canTransitionOpportunity("paused", "published")).toBe(false);
    expect(canTransitionOpportunity("paused", "pending_review")).toBe(true);
  });

  it("exposes public opportunity filters without authentication", async () => {
    const caller = appRouter.createCaller(makeContext(null));
    await expect(caller.opportunities.filters()).resolves.toMatchObject({
      districts: expect.arrayContaining(["Warwick"]),
      routes: expect.arrayContaining(["Apprenticeship"]),
    });
  });

  it("rejects student access to admin dashboard before database access", async () => {
    const caller = appRouter.createCaller(makeContext(STUDENT_A));
    await expect(caller.admin.dashboard()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("protects runtime diagnostics from unauthenticated users and students", async () => {
    const anonymous = appRouter.createCaller(makeContext(null));
    await expect(anonymous.admin.runtimeDiagnostics()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    const student = appRouter.createCaller(makeContext(STUDENT_A));
    await expect(student.admin.runtimeDiagnostics()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("rejects student access to verification history and sync diagnostics", async () => {
    const caller = appRouter.createCaller(makeContext(STUDENT_A));
    await expect(
      caller.admin.opportunities.verificationHistory({
        id: "00000000-0000-4000-8000-000000000001",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(caller.admin.sources.syncRuns()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("keeps durable takedown suppression admin-only and requires a reason", async () => {
    const studentCaller = appRouter.createCaller(makeContext(STUDENT_A));
    await expect(
      studentCaller.admin.opportunities.suppressForTakedown({
        id: "00000000-0000-4000-8000-000000000001",
        reason: "Rights-holder removal request.",
      })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });

    const adminCaller = appRouter.createCaller(makeContext(ADMIN_USER));
    await expect(
      adminCaller.admin.opportunities.suppressForTakedown({
        id: "00000000-0000-4000-8000-000000000001",
        reason: "   ",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects unauthenticated saves", async () => {
    const caller = appRouter.createCaller(makeContext(null));
    await expect(
      caller.opportunities.save({
        opportunityId: "00000000-0000-4000-8000-000000000001",
      })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejects unauthenticated application tracking before database access", async () => {
    const caller = appRouter.createCaller(makeContext(null));
    await expect(
      caller.applications.create({
        opportunityId: "00000000-0000-4000-8000-000000000001",
      })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("validates admin draft input before attempting persistence", async () => {
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));
    await expect(
      caller.admin.opportunities.createDraft({
        title: "",
        description: "",
        type: "apprenticeship",
        isRemoteEligible: false,
        requiredSkills: [],
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it.each(["1!", "!A", "ÅB"])(
    "rejects invalid country code %s for create and update before persistence",
    async countryCode => {
      const caller = appRouter.createCaller(makeContext(ADMIN_USER));
      await expect(
        caller.admin.opportunities.createDraft({
          title: "Test opportunity",
          description: "Description",
          type: "apprenticeship",
          isRemoteEligible: false,
          requiredSkills: [],
          countryCode,
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
      await expect(
        caller.admin.opportunities.updateDraft({
          id: "00000000-0000-4000-8000-000000000001",
          changes: { countryCode },
        })
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
  );

  it("normalizes lowercase country codes to uppercase", () => {
    expect(
      opportunityFields.parse({
        title: "Test opportunity",
        description: "Description",
        type: "apprenticeship",
        countryCode: "gb",
        isRemoteEligible: false,
        requiredSkills: [],
      }).countryCode
    ).toBe("GB");
  });

  it("rejects incomplete workplace coordinate pairs before persistence", async () => {
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));
    await expect(
      caller.admin.opportunities.createDraft({
        title: "Test opportunity",
        description: "Description",
        type: "apprenticeship",
        isRemoteEligible: false,
        requiredSkills: [],
        workplaceLatitude: 52.28,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.admin.opportunities.updateDraft({
        id: "00000000-0000-4000-8000-000000000001",
        changes: { workplaceLongitude: -1.58 },
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.admin.opportunities.updateDraft({
        id: "00000000-0000-4000-8000-000000000001",
        changes: { workplaceLatitude: null, workplaceLongitude: -1.58 },
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects unrecognised source update fields before persistence", async () => {
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));
    await expect(
      caller.admin.sources.update({
        id: "00000000-0000-4000-8000-000000000001",
        changes: { unexpectedPrivilege: true },
      } as never)
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects empty organisation updates before persistence", async () => {
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));
    await expect(
      caller.admin.organisations.update({
        id: "00000000-0000-4000-8000-000000000001",
        changes: {},
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
