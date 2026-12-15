import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const adminPage = await readFile(
  new URL("./Admin.tsx", import.meta.url),
  "utf8"
);

describe("Admin published opportunity removal", () => {
  it("routes removal through durable takedown suppression and keeps pause separate", () => {
    expect(adminPage).toContain(
      "trpc.admin.opportunities.suppressForTakedown.useMutation({"
    );
    expect(adminPage).toContain("suppressForTakedown.mutate({");
    expect(adminPage).toContain(
      "Enter the reason for this takedown/removal (required):"
    );
    expect(adminPage).toContain("if (!reason?.trim())");
    expect(adminPage).toContain("Reason: ${reason.trim()}");
    expect(adminPage).toContain("aria-busy={suppressForTakedown.isPending}");
    expect(adminPage).toContain("disabled={suppressForTakedown.isPending}");
    expect(adminPage).toContain('<span role="status">Removing…</span>');
    expect(adminPage).toContain("pause.mutate({");
    expect(adminPage).not.toContain("close.mutate({");
  });
});
