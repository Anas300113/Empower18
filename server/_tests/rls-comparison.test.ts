import { readFileSync } from "node:fs";
import postgres from "postgres";
import { expect, it } from "vitest";
import { compareRls } from "../../scripts/compare-rls";
import { getTestDatabaseUrl } from "./helpers/db-harness";

const rule = {
  name: "owner",
  command: "ALL",
  mode: "PERMISSIVE",
  roles: ["anon", "authenticated"],
  using: "a".repeat(64),
  withCheck: null,
};
const owner = {
  name: "documents",
  enabled: true,
  forced: false,
  policies: [rule],
};
const legacy = { name: "legacy", enabled: false, forced: false, policies: [] };
const reference = { version: 1, schema: "public", tables: [owner, legacy] };

it("ignores ordering but flags disabled tables even with complete parity", () => {
  const report = compareRls(reference, {
    ...reference,
    tables: [
      legacy,
      { ...owner, policies: [{ ...rule, roles: [...rule.roles].reverse() }] },
    ],
  });
  expect(report.changes).toEqual([]);
  expect(report.observed).toEqual({
    tables: 2,
    policies: 1,
    disabled: ["legacy"],
  });
});

it("reports both RLS flags and missing or additional tables and policies", () => {
  const current = {
    ...reference,
    tables: [
      {
        ...owner,
        enabled: false,
        forced: true,
        policies: [{ ...rule, name: "replacement" }],
      },
      { ...legacy, name: "other" },
    ],
  };
  expect(compareRls(reference, current).changes).toEqual([
    '"documents" RLS enabled true -> false',
    '"documents" RLS forced false -> true',
    'Extra "documents" policy "replacement"',
    'Extra table "other"',
    'Missing "documents" policy "owner"',
    'Missing table "legacy"',
  ]);
});

it.each([
  ["command", "UPDATE"],
  ["mode", "RESTRICTIVE"],
  ["roles", ["anon"]],
  ["using", null],
  ["withCheck", "b".repeat(64)],
] as const)(
  "identifies a changed %s without echoing policy contents",
  (field, value) => {
    const changed = { ...owner, policies: [{ ...rule, [field]: value }] };
    expect(
      compareRls(reference, { ...reference, tables: [changed, legacy] }).changes
    ).toEqual([`"documents" policy "owner" changed ${field}`]);
  }
);

it("rejects incomplete, ambiguous and out-of-scope snapshots", () => {
  for (const invalid of [
    { ...reference, schema: "auth" },
    { ...reference, version: 2 },
    { ...reference, tables: [] },
    { ...reference, tables: [owner, owner] },
    { ...reference, tables: [{ ...owner, policies: [rule, rule] }] },
    {
      ...reference,
      tables: [{ ...owner, policies: [{ ...rule, using: "raw SQL" }] }],
    },
    { ...reference, tables: [{ name: "documents" }] },
  ])
    expect(() => compareRls(reference, invalid)).toThrow();
});

it.skipIf(!process.env.TEST_DATABASE_URL)(
  "exports every local public table and policy from read-only PostgreSQL",
  async () => {
    const sql = postgres(getTestDatabaseUrl(), { max: 1 });
    try {
      const query = readFileSync("scripts/rls-snapshot.sql", "utf8");
      const results = await sql.unsafe(query).simple();
      const snapshot = results[2][0].snapshot;
      const report = compareRls(snapshot, snapshot);
      const [counts] = await sql`SELECT
      (SELECT count(*)::int FROM pg_tables WHERE schemaname='public') AS tables,
      (SELECT count(*)::int FROM pg_policies WHERE schemaname='public') AS policies`;
      expect(counts.policies).toBeGreaterThan(0);
      expect(report.reference).toMatchObject(counts);
      expect(snapshot.tables).toContainEqual(
        expect.objectContaining({ name: "users", enabled: true, policies: [] })
      );
      expect(snapshot.tables).toContainEqual(
        expect.objectContaining({
          name: "cv_documents",
          enabled: true,
          policies: expect.arrayContaining([
            expect.objectContaining({ name: "cv_documents_owner_policy" }),
          ]),
        })
      );
    } finally {
      await sql.end();
    }
  }
);
