import { describe, expect, it } from "vitest";
import { canActivateSource, type SourceActivationCandidate } from "./sourceOnboardingPayload";

const readySource: SourceActivationCandidate = {
  isActive: false,
  manualOnly: false,
  connectorId: "ashby",
  connectorConfig: { configured: true },
  rightsHolderName: "Example Ltd",
  permissionEvidenceReference: "https://example.org/permission",
  permissionGrantedAt: new Date("2026-12-01T00:00:00.000Z"),
  approvedDomains: ["careers.example.org"],
  approvedRecruitmentProviderDomains: ["jobs.ashbyhq.com"],
};

describe("source activation readiness", () => {
  it("allows eligible inactive automated sources", () => {
    expect(canActivateSource(readySource)).toBe(true);
  });

  it("keeps Workopia and other manual-only sources inactive", () => {
    expect(
      canActivateSource({
        ...readySource,
        connectorId: "workopia",
        connectorConfig: null,
        manualOnly: true,
      })
    ).toBe(false);
    expect(canActivateSource({ ...readySource, manualOnly: true })).toBe(
      false
    );
  });

  it("requires connector configuration, permission evidence, and both domain lists", () => {
    expect(canActivateSource({ ...readySource, connectorConfig: null })).toBe(
      false
    );
    expect(
      canActivateSource({ ...readySource, permissionEvidenceReference: null })
    ).toBe(false);
    expect(canActivateSource({ ...readySource, approvedDomains: [] })).toBe(
      false
    );
    expect(
      canActivateSource({
        ...readySource,
        approvedRecruitmentProviderDomains: [],
      })
    ).toBe(false);
  });

  it("does not offer a second activation for an active source", () => {
    expect(canActivateSource({ ...readySource, isActive: true })).toBe(false);
  });
});
