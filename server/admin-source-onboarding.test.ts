import { afterEach, describe, expect, it, vi } from "vitest";
import { ADMIN_USER, STUDENT_A } from "./_tests/helpers/fixtures";
import { makeContext } from "./_tests/helpers/context";
import { buildSourceOnboardingPayload } from "../client/src/pages/sourceOnboardingPayload";

const mocks = vi.hoisted(() => ({
  createSource: vi.fn(),
  activateSource: vi.fn(),
  updateSource: vi.fn(),
  getSource: vi.fn(),
}));

vi.mock("./db/opportunities", async importOriginal => ({
  ...(await importOriginal<typeof import("./db/opportunities")>()),
  createSource: mocks.createSource,
  activateSource: mocks.activateSource,
  updateSource: mocks.updateSource,
  getSource: mocks.getSource,
}));

import { appRouter } from "./routers";

const validOnboardingInput = {
  name: "Example employer",
  provider: "ashby" as const,
  boardName: "example-board",
  rightsHolderName: "Example Employer Ltd",
  permissionEvidenceReference: "https://evidence.example/permission",
  permissionGrantedAt: new Date("2026-01-01T00:00:00.000Z"),
  approvedCanonicalDomains: ["jobs.example.org"],
  approvedApplicationDomains: ["apply.example.org"],
};

afterEach(() => {
  vi.clearAllMocks();
});

describe("admin source onboarding", () => {
  it("creates a per-board source inactive with automatic publication disabled", async () => {
    mocks.createSource.mockResolvedValue({ id: "source-id" });
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await caller.admin.sources.onboard(validOnboardingInput);

    expect(mocks.createSource).toHaveBeenCalledWith(
      ADMIN_USER.id,
      expect.objectContaining({
        connectorId: "ashby",
        connectorConfig: { boardName: "example-board" },
        rightsHolderName: "Example Employer Ltd",
        permissionEvidenceReference:
          validOnboardingInput.permissionEvidenceReference,
        permissionGrantedAt: validOnboardingInput.permissionGrantedAt,
        approvedDomains: ["jobs.example.org"],
        approvedRecruitmentProviderDomains: ["apply.example.org"],
        autoPublishEnabled: false,
        isActive: false,
        reliabilityStatus: "unknown",
      })
    );
  });

  it("maps required Admin evidence fields and keeps Workopia manual-only and inactive", async () => {
    const payload = buildSourceOnboardingPayload({
      name: "Workopia",
      provider: "workopia",
      boardName: "",
      rightsHolderName: "Workopia rights holder",
      permissionEvidenceReference: "https://evidence.example/grant",
      permissionGrantedAt: "2026-01-01",
      approvedCanonicalDomains:
        "jobs.workopia.example, careers.workopia.example",
      approvedApplicationDomains: "apply.workopia.example",
      officialUrl: "https://workopia.example",
    });
    expect(payload).toMatchObject({
      provider: "workopia",
      manualOnly: true,
      rightsHolderName: "Workopia rights holder",
      permissionEvidenceReference: "https://evidence.example/grant",
      approvedCanonicalDomains: [
        "jobs.workopia.example",
        "careers.workopia.example",
      ],
      approvedApplicationDomains: ["apply.workopia.example"],
    });
    mocks.createSource.mockResolvedValue({ id: "workopia-id" });
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await caller.admin.sources.onboard(payload);

    expect(mocks.createSource).toHaveBeenCalledWith(
      ADMIN_USER.id,
      expect.objectContaining({
        connectorId: "workopia",
        rightsHolderName: "Workopia rights holder",
        permissionEvidenceReference: "https://evidence.example/grant",
        permissionGrantedAt: expect.any(Date),
        approvedDomains: ["jobs.workopia.example", "careers.workopia.example"],
        approvedRecruitmentProviderDomains: ["apply.workopia.example"],
        manualOnly: true,
        autoPublishEnabled: false,
        isActive: false,
      })
    );
  });

  it("rejects non-HTTPS/non-path evidence references", async () => {
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await expect(
      caller.admin.sources.onboard({
        ...validOnboardingInput,
        permissionEvidenceReference: "just a note, not a reference",
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.createSource).not.toHaveBeenCalled();
  });

  it("rejects IP-literal allowlist entries", async () => {
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await expect(
      caller.admin.sources.onboard({
        ...validOnboardingInput,
        approvedCanonicalDomains: ["127.0.0.1"],
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.createSource).not.toHaveBeenCalled();
  });

  it("defaults generic source creation to inactive", async () => {
    mocks.createSource.mockResolvedValue({ id: "source-id" });
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await caller.admin.sources.create({
      name: "Example legacy source",
      type: "api",
      connectorId: "lever",
    });

    expect(mocks.createSource).toHaveBeenCalledWith(
      ADMIN_USER.id,
      expect.objectContaining({ isActive: false })
    );
  });

  it("rejects generic Workopia source creation when manual-only is false", async () => {
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await expect(
      caller.admin.sources.create({
        name: "Workopia listings",
        type: "api",
        connectorId: "workopia",
        manualOnly: false,
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.createSource).not.toHaveBeenCalled();
  });

  it("rejects generic Workopia updates that disable manual-only", async () => {
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await expect(
      caller.admin.sources.update({
        id: "00000000-0000-4000-8000-000000000001",
        changes: { connectorId: "workopia", manualOnly: false },
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.updateSource).not.toHaveBeenCalled();
  });

  it("rejects partial updates that disable manual-only on an existing Workopia source", async () => {
    mocks.getSource.mockResolvedValue({ connectorId: "workopia" });
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await expect(
      caller.admin.sources.update({
        id: "00000000-0000-4000-8000-000000000001",
        changes: { manualOnly: false },
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.updateSource).not.toHaveBeenCalled();
  });

  it("rejects connectorId-only updates that would leave Workopia non-manual-only", async () => {
    mocks.getSource.mockResolvedValue({
      type: "api",
      connectorId: "workopia",
      manualOnly: true,
    });
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await expect(
      caller.admin.sources.update({
        id: "00000000-0000-4000-8000-000000000001",
        changes: { connectorId: "workopia" },
      })
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.updateSource).not.toHaveBeenCalled();
  });

  it("repairs a legacy Workopia source by deactivating it and forcing manual-only", async () => {
    mocks.getSource.mockResolvedValue({
      type: "api",
      connectorId: "workopia",
      manualOnly: false,
      isActive: true,
    });
    mocks.updateSource.mockResolvedValue({
      connectorId: "workopia",
      manualOnly: true,
      isActive: false,
    });
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await caller.admin.sources.update({
      id: "00000000-0000-4000-8000-000000000001",
      changes: { isActive: false },
    });

    expect(mocks.updateSource).toHaveBeenCalledWith(
      ADMIN_USER.id,
      "00000000-0000-4000-8000-000000000001",
      { isActive: false, manualOnly: true }
    );
  });

  it("preserves ordinary partial-update behavior for other providers", async () => {
    const before = {
      type: "api",
      connectorId: "greenhouse",
      manualOnly: false,
    };
    mocks.getSource.mockResolvedValue(before);
    mocks.updateSource.mockResolvedValue({ ...before, connectorId: "ashby" });
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await expect(
      caller.admin.sources.update({
        id: "00000000-0000-4000-8000-000000000001",
        changes: { connectorId: "ashby" },
      })
    ).resolves.toEqual({ ...before, connectorId: "ashby" });
    expect(mocks.updateSource).toHaveBeenCalledWith(
      ADMIN_USER.id,
      "00000000-0000-4000-8000-000000000001",
      { connectorId: "ashby" }
    );
  });

  it("rejects legacy non-manual Workopia activation at the route boundary", async () => {
    mocks.getSource.mockResolvedValue({
      connectorId: "workopia",
      connectorConfig: null,
      manualOnly: false,
    });
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await expect(
      caller.admin.sources.activate({
        id: "00000000-0000-4000-8000-000000000001",
      })
    ).rejects.toThrow("Workopia sources must be manual-only before activation");
    expect(mocks.activateSource).not.toHaveBeenCalled();
  });

  it("allows activation of a non-Workopia source through the dedicated operation", async () => {
    const source = {
      id: "00000000-0000-4000-8000-000000000001",
      connectorId: "ashby",
      connectorConfig: { boardName: "valid-board" },
      manualOnly: false,
      isActive: true,
    };
    mocks.getSource.mockResolvedValue(source);
    mocks.activateSource.mockResolvedValue(source);
    const caller = appRouter.createCaller(makeContext(ADMIN_USER));

    await expect(
      caller.admin.sources.activate({ id: source.id })
    ).resolves.toEqual(source);
    expect(mocks.activateSource).toHaveBeenCalledWith(ADMIN_USER.id, source.id);
  });

  it.each([
    ["ashby", {}],
    ["ashby", { boardName: "  " }],
    ["greenhouse", { boardToken: "" }],
    ["lever", null],
  ])(
    "rejects activation with missing %s connector identifiers",
    async (connectorId, connectorConfig) => {
      const source = {
        id: "00000000-0000-4000-8000-000000000001",
        connectorId,
        connectorConfig,
        manualOnly: false,
      };
      mocks.getSource.mockResolvedValue(source);
      const caller = appRouter.createCaller(makeContext(ADMIN_USER));

      await expect(
        caller.admin.sources.activate({ id: source.id })
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
      });
      expect(mocks.activateSource).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["ashby", { boardName: "example-board" }],
    ["greenhouse", { boardToken: "example-board" }],
    ["lever", { company: "example-company" }],
  ])(
    "allows activation with valid %s connector identifiers",
    async (connectorId, connectorConfig) => {
      const source = {
        id: "00000000-0000-4000-8000-000000000001",
        connectorId,
        connectorConfig,
        manualOnly: false,
      };
      mocks.getSource.mockResolvedValue(source);
      mocks.activateSource.mockResolvedValue({ ...source, isActive: true });
      const caller = appRouter.createCaller(makeContext(ADMIN_USER));

      await caller.admin.sources.activate({ id: source.id });
      expect(mocks.activateSource).toHaveBeenCalledWith(
        ADMIN_USER.id,
        source.id
      );
    }
  );

  it("denies students before source onboarding can create a record", async () => {
    const caller = appRouter.createCaller(makeContext(STUDENT_A));

    await expect(
      caller.admin.sources.onboard(validOnboardingInput)
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.createSource).not.toHaveBeenCalled();
  });
});
