import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";

const name = z.string().min(1).max(63);
const digest = z
  .string()
  .regex(/^[a-f0-9]{64}$/)
  .nullable();
const unique = (values: string[]) => new Set(values).size === values.length;
const policy = z.strictObject({
  name,
  command: z.enum(["ALL", "SELECT", "INSERT", "UPDATE", "DELETE"]),
  mode: z.enum(["PERMISSIVE", "RESTRICTIVE"]),
  roles: z
    .array(name)
    .min(1)
    .refine(unique)
    .transform(roles => roles.sort()),
  using: digest,
  withCheck: digest,
});
const table = z.strictObject({
  name,
  enabled: z.boolean(),
  forced: z.boolean(),
  policies: z.array(policy).refine(rows => unique(rows.map(row => row.name))),
});
const snapshot = z.strictObject({
  version: z.literal(1),
  schema: z.literal("public"),
  tables: z
    .array(table)
    .min(1)
    .refine(rows => unique(rows.map(row => row.name))),
});
type Snapshot = z.infer<typeof snapshot>;

function named<T extends { name: string }>(rows: T[]) {
  return new Map(rows.map(row => [row.name, row]));
}

export function compareRls(reference: unknown, observed: unknown) {
  const expected = snapshot.parse(reference);
  const actual = snapshot.parse(observed);
  const changes: string[] = [];
  const tables = named(actual.tables);
  for (const row of expected.tables) {
    const current = tables.get(row.name);
    const label = JSON.stringify(row.name);
    if (!current) {
      changes.push(`Missing table ${label}`);
      continue;
    }
    tables.delete(row.name);
    for (const key of ["enabled", "forced"] as const) {
      if (row[key] !== current[key])
        changes.push(`${label} RLS ${key} ${row[key]} -> ${current[key]}`);
    }
    const policies = named(current.policies);
    for (const rule of row.policies) {
      const observedRule = policies.get(rule.name);
      const path = `${label} policy ${JSON.stringify(rule.name)}`;
      if (!observedRule) {
        changes.push(`Missing ${path}`);
        continue;
      }
      policies.delete(rule.name);
      for (const key of [
        "command",
        "mode",
        "roles",
        "using",
        "withCheck",
      ] as const) {
        if (JSON.stringify(rule[key]) !== JSON.stringify(observedRule[key]))
          changes.push(`${path} changed ${key}`);
      }
    }
    for (const extra of policies.keys())
      changes.push(`Extra ${label} policy ${JSON.stringify(extra)}`);
  }
  for (const extra of tables.keys())
    changes.push(`Extra table ${JSON.stringify(extra)}`);
  return {
    changes: changes.sort(),
    reference: counts(expected),
    observed: counts(actual),
  };
}

function counts(data: Snapshot) {
  return {
    tables: data.tables.length,
    policies: data.tables.reduce((sum, t) => sum + t.policies.length, 0),
    disabled: data.tables
      .filter(t => !t.enabled)
      .map(t => t.name)
      .sort(),
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const paths = process.argv.slice(2);
    if (paths.length !== 2 || resolve(paths[0]) === resolve(paths[1]))
      throw new Error();
    const read = (path: string) =>
      JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
    const report = compareRls(read(paths[0]), read(paths[1]));
    console.log(JSON.stringify(report, null, 2));
    process.exitCode = report.changes.length ? 1 : 0;
  } catch {
    console.error(
      "Provide two distinct, valid snapshot files in reference and observed order."
    );
    process.exitCode = 2;
  }
}
