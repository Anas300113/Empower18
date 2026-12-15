import { afterEach, describe, expect, it, vi } from "vitest";
import type { OpportunitySource } from "../../../drizzle/schema";

const fetchConnector = vi.fn();
const { getDb } = vi.hoisted(() => ({ getDb: vi.fn() }));
vi.mock("./registry", () => ({
  createConnector: () => ({ fetchOpportunities: fetchConnector }),
  resolveConnectorConfig: (_id: string, config: unknown) => config,
}));
vi.mock("../../db", () => ({ getDb }));

import { dryRunOpportunitySource } from "./ingestion";

const source = {
  id: "source-1",
  name: "Example",
  type: "api",
  connectorId: "greenhouse",
  connectorConfig: { boardToken: "example" },
  manualOnly: false,
  autoPublishEnabled: true,
  republishingPermissionEvidence: "evidence",
  rightsHolderName: "Example Rights Holder",
  permissionEvidenceReference: "https://evidence.example/permission",
  permissionGrantedAt: new Date("2026-01-01T00:00:00Z"),
  approvedDomains: ["jobs.example.org"],
  approvedRecruitmentProviderDomains: ["jobs.example.org"],
  isActive: true,
  reliabilityStatus: "healthy",
} as unknown as OpportunitySource;

afterEach(() => {
  vi.restoreAllMocks();
  fetchConnector.mockReset();
});

describe("read-only source onboarding dry run", () => {
  it("returns per-record reasons and a would-publish count without touching persistence", async () => {
    fetchConnector.mockResolvedValue({
      items: [
        {
          sourceRecordId: "rec-1",
          title: "Apprentice",
          description: "Role details",
          type: "apprenticeship",
          canonicalUrl: "https://jobs.example.org/role/1",
          externalApplicationUrl: "https://jobs.example.org/apply/1",
          isRemoteEligible: true,
          minAge: 16,
          maxAge: 24,
          applicationDeadlineAt: new Date("2099-01-01T00:00:00Z"),
          classificationNeedsReview: false,
        },
      ],
      hasMore: false,
    });
    const http = vi.fn(
      async (input: RequestInfo | URL) =>
        new Response(null, {
          status: 200,
          headers: { "x-final-url": String(input) },
        })
    );
    vi.stubGlobal("fetch", http);
    const result = await dryRunOpportunitySource(source);
    expect(result.fetchedCount).toBe(1);
    expect(result.wouldPublishCount).toBe(1);
    expect(result.records[0]).toMatchObject({
      sourceRecordId: "rec-1",
      wouldPublish: true,
      rejectionReasons: [],
    });
    expect(fetchConnector).toHaveBeenCalledTimes(1);
    expect(fetchConnector).toHaveBeenCalledWith(
      expect.objectContaining({ maxResponseBytes: 256 * 1024 })
    );
    expect(getDb).not.toHaveBeenCalled();
    expect(http).toHaveBeenCalledTimes(2);
    expect(http).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ redirect: "manual" }));
  });

  it("reports listing-level rejection reasons and source-level blockers separately", async () => {
    fetchConnector.mockResolvedValue({
      items: [
        {
          sourceRecordId: "rec-2",
          title: "",
          description: "",
          type: "full_time",
          canonicalUrl: "http://wrong.example/1",
          externalApplicationUrl: "https://wrong.example/apply",
          isRemoteEligible: true,
          minAge: null,
          maxAge: null,
        },
      ],
      hasMore: false,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        new Response(null, {
          status: 200,
          headers: { "x-final-url": String(input) },
        })
      )
    );
    const result = await dryRunOpportunitySource({
      ...source,
      isActive: false,
    } as OpportunitySource);
    expect(result.wouldPublishCount).toBe(0);
    expect(result.sourceBlockers).toContain(
      "source inactive; activation is a separate admin action"
    );
    expect(result.records[0]?.rejectionReasons).toEqual(
      expect.arrayContaining([
        "title and description",
        "HTTPS canonical URL on an approved domain",
        "HTTPS application URL on an approved domain",
        "valid explicit age range",
        "future deadline or expiry",
      ])
    );
  });

  it("does not count eligible records as publishable while source-level gates remain blocked", async () => {
    fetchConnector.mockResolvedValue({
      items: [{
        sourceRecordId: "rec-eligible",
        title: "Apprentice",
        description: "Role details",
        type: "apprenticeship",
        canonicalUrl: "https://jobs.example.org/role/1",
        externalApplicationUrl: "https://jobs.example.org/apply/1",
        isRemoteEligible: true,
        minAge: 16,
        maxAge: 24,
        applicationDeadlineAt: new Date("2099-01-01T00:00:00Z"),
        classificationNeedsReview: false,
      }],
      hasMore: false,
    });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 200 })));
    const result = await dryRunOpportunitySource({
      ...source,
      isActive: false,
    } as OpportunitySource);
    expect(result.eligibleIfSourceGatesClearedCount).toBe(1);
    expect(result.wouldPublishCount).toBe(0);
    expect(result.records[0]).toMatchObject({
      wouldPublish: false,
      rejectionReasons: [],
    });
    expect(result.sourceBlockers).toContain(
      "source inactive; activation is a separate admin action"
    );
  });

  it("marks Lever dry-runs incomplete when maxPages is reached with another page available", async () => {
    fetchConnector
      .mockResolvedValueOnce({
        items: [{
          sourceRecordId: "lever-page-1", title: "Apprentice", description: "Role details",
          type: "apprenticeship", canonicalUrl: "https://jobs.example.org/role/1",
          externalApplicationUrl: "https://jobs.example.org/apply/1", isRemoteEligible: true,
          minAge: 16, maxAge: 24, applicationDeadlineAt: new Date("2099-01-01T00:00:00Z"),
        }], hasMore: true, nextCursor: "1",
      });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 200 })));
    const result = await dryRunOpportunitySource({
      ...source, connectorId: "lever", connectorConfig: { company: "example" },
    } as OpportunitySource, { maxPages: 1 });
    expect(fetchConnector).toHaveBeenCalledTimes(1);
    expect(result.complete).toBe(false);
    expect(result.fetchedCount).toBe(1);
    expect(result.eligibleIfSourceGatesClearedCount).toBe(1);
    expect(result.wouldPublishCount).toBe(1);
    expect(result.records).toHaveLength(1);
    expect(getDb).not.toHaveBeenCalled();
  });

  it("fails closed on redirects outside the approved domain without requesting the target", async () => {
    fetchConnector.mockResolvedValue({
      items: [{
        sourceRecordId: "redirected", title: "Apprentice", description: "Role details",
        type: "apprenticeship", canonicalUrl: "https://jobs.example.org/role/2",
        externalApplicationUrl: "https://jobs.example.org/apply/2", isRemoteEligible: true,
        minAge: 16, maxAge: 24, applicationDeadlineAt: new Date("2099-01-01T00:00:00Z"),
      }], hasMore: false,
    });
    const http = vi.fn(async (_input: RequestInfo | URL) => {
      if (http.mock.calls.length === 1) return new Response(null, { status: 200 });
      return new Response(null, {
        status: 302, headers: { location: "https://evil.example/apply" },
      });
    });
    vi.stubGlobal("fetch", http);
    const result = await dryRunOpportunitySource(source);
    expect(result.records[0]?.wouldPublish).toBe(false);
    expect(result.records[0]?.rejectionReasons).toContain("validated HTTPS redirect destination");
    expect(http).toHaveBeenCalledTimes(2);
    expect(http).toHaveBeenNthCalledWith(1, "https://jobs.example.org/role/2", expect.objectContaining({ redirect: "manual" }));
    expect(http).toHaveBeenNthCalledWith(2, "https://jobs.example.org/apply/2", expect.objectContaining({ redirect: "manual" }));
    expect(getDb).not.toHaveBeenCalled();
  });

  it("caps dry-run pages, records, response bytes and check concurrency", async () => {
    fetchConnector.mockResolvedValue({ items: Array.from({ length: 1001 }, (_, index) => ({
      sourceRecordId: `rec-${index}`, title: "T", description: "D", canonicalUrl: "https://jobs.example.org/x",
      type: "work_experience", isRemoteEligible: true,
    })), hasMore: true, nextCursor: "next" });
    await expect(dryRunOpportunitySource(source, { maxPages: 999, pageSize: 999 })).rejects.toThrow("record limit");
    expect(fetchConnector).toHaveBeenCalledTimes(1);
    expect(fetchConnector).toHaveBeenCalledWith(expect.objectContaining({ pageSize: 50 }));
    expect(getDb).not.toHaveBeenCalled();
  });

  it("surfaces inactive, unhealthy and default-off source blockers distinctly", async () => {
    fetchConnector.mockResolvedValue({ items: [], hasMore: false });
    const result = await dryRunOpportunitySource({
      ...source, isActive: false, reliabilityStatus: "unknown", autoPublishEnabled: false,
    } as OpportunitySource);
    expect(result.sourceBlockers).toEqual(expect.arrayContaining([
      "source inactive; activation is a separate admin action",
      "source health is not healthy",
      "automatic publication disabled (default-off)",
    ]));
    expect(result.wouldPublishCount).toBe(0);
    expect(getDb).not.toHaveBeenCalled();
  });
});
