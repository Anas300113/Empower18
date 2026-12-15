import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const adminPage = await readFile(
  new URL("./Admin.tsx", import.meta.url),
  "utf8"
);

describe("Admin published opportunity removal", () => {
  it("suppresses feed-backed listings and retains explicit confirmation and reason", () => {
    expect(adminPage).toContain(
      "trpc.admin.opportunities.suppressForTakedown.useMutation({"
    );
    expect(adminPage).toContain("item.sourceId && item.sourceRecordId");
    expect(adminPage).toContain("if (hasFeedIdentity)");
    expect(adminPage).toContain("suppressForTakedown.mutate(input)");
    expect(adminPage).toContain(
      "Enter the reason for this takedown/removal (required):"
    );
    expect(adminPage).toContain("if (!reason?.trim())");
    expect(adminPage).toContain("Reason: ${reason.trim()}");
    expect(adminPage).toContain("Reason: ${reason.trim()}");
    expect(adminPage).toContain("aria-busy={removalPending}");
    expect(adminPage).toContain("disabled={removalPending}");
    expect(adminPage).toContain('<span role="status">Removing…</span>');
  });

  it("closes listings without feed identity and keeps pause separate", () => {
    expect(adminPage).toContain("trpc.admin.opportunities.close.useMutation({");
    expect(adminPage).toContain("else close.mutate(input)");
    expect(adminPage).toContain("pause.mutate({");
  });
});
