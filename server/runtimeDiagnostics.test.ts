import { describe, expect, it } from "vitest";
import { buildRuntimeDiagnostics } from "./runtimeDiagnostics";

const source = {
  id: "source-1",
  name: "Example feed",
  isActive: true,
  apiEndpoint: "https://feed.invalid?token=do-not-return",
  connectorConfig: { boardToken: "secret-token" },
};
const run = {
  sourceId: source.id,
  status: "completed",
  startedAt: "2026-12-14T12:00:00.000Z",
  completedAt: "2026-12-14T12:01:00.000Z",
  fetchedCount: 10,
  insertedCount: 2,
  updatedCount: 3,
  skippedCount: 5,
  closedCount: 0,
  errorCount: 0,
  errors: [{ raw: "sensitive provider response" }],
};

describe("runtime diagnostics formatter", () => {
  it("derives and returns only a Supabase project ref, never the URL or secret fields", () => {
    const result = buildRuntimeDiagnostics(
      { supabaseUrl: "https://abc123xyz.supabase.co/path?key=private" },
      [source],
      [run]
    );
    const serialized = JSON.stringify(result);
    expect(result.projectRef).toBe("abc123xyz");
    expect(serialized).not.toContain("supabase.co");
    expect(serialized).not.toContain("private");
    expect(serialized).not.toContain("secret-token");
    expect(serialized).not.toContain("sensitive provider response");
    expect(Object.keys(result)).toEqual(["projectRef", "sources"]);
    expect(Object.keys(result.sources[0])).toEqual([
      "id",
      "name",
      "isActive",
      "latestSync",
    ]);
  });

  it("prefers an explicit environment project ref and omits malformed config", () => {
    expect(
      buildRuntimeDiagnostics(
        {
          projectRef: "explicit123",
          supabaseUrl: "https://other123.supabase.co",
        },
        [],
        []
      ).projectRef
    ).toBe("explicit123");
    expect(
      buildRuntimeDiagnostics(
        { projectRef: "https://bad.invalid", supabaseUrl: "not a url" },
        [],
        []
      ).projectRef
    ).toBeNull();
  });

  it("is a pure read-only projection and reports source state and latest counts", () => {
    const result = buildRuntimeDiagnostics({}, [source], [run]);
    expect(result.sources[0]).toMatchObject({
      id: "source-1",
      name: "Example feed",
      isActive: true,
      latestSync: {
        status: "completed",
        fetchedCount: 10,
        insertedCount: 2,
        updatedCount: 3,
      },
    });
    expect(source.isActive).toBe(true);
    expect(run.status).toBe("completed");
    expect(result.sources[0].latestSync).not.toHaveProperty("errors");
  });
});
