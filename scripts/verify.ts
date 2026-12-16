import { relative } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { disposableUrl } from "../server/_tests/helpers/disposable-url";

const url = disposableUrl(process.env.TEST_DATABASE_URL);
for (const name of ["DATABASE_URL", "MIGRATION_DATABASE_URL"]) {
  if (process.env[name] && process.env[name] !== url) {
    throw new Error("Refusing mismatched " + name);
  }
}
const pnpm = process.env.npm_execpath;
if (!pnpm) throw new Error("Use pnpm verify");
const env = {
  ...process.env,
  DATABASE_URL: url,
  MIGRATION_DATABASE_URL: url,
  VITE_SUPABASE_URL: "http://127.0.0.1:4175",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_e2e",
  E18_VERIFY_BUILD: "1",
};

function run(...args: string[]) {
  const result = spawnSync(process.execPath, [pnpm!, ...args], {
    stdio: "inherit",
    env,
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

for (const script of [
  "check:encoding",
  "check:structure",
  "check",
  "lint",
  "test:rls:bootstrap",
  "db:migrate",
  "test:rls:grant",
])
  run(script);
mkdirSync("coverage", { recursive: true });
run(
  "exec",
  "vitest",
  "run",
  "--reporter=default",
  "--reporter=json",
  "--outputFile.json=coverage/verify.json"
);
const report = JSON.parse(readFileSync("coverage/verify.json", "utf8"));
if (!report.numPassedTests || report.numPendingTests || report.numTodoTests) {
  throw new Error("Required test suite was empty or skipped cases");
}
const testedFiles = new Set(
  report.testResults.map((suite: { name: string }) =>
    relative(process.cwd(), suite.name).replaceAll("\\", "/")
  )
);
for (const file of execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
  { encoding: "utf8" }
).split("\0")) {
  if (
    !/\.(?:test|spec)\.tsx?$/.test(file) &&
    file !== "server/_tests/rls/rls-tests.ts"
  )
    continue;
  if (/^tests\/(e2e|integration)\/.*\.spec\.ts$/.test(file)) continue;
  if (!testedFiles.has(file))
    throw new Error("Missing test result for " + file);
}
run("build");
run("test:e2e");
run("exec", "playwright", "test", "-c", "playwright.integration.config.ts");
for (const diff of [
  [],
  ["--cached"],
  ...(process.env.VERIFY_BASE ? [[process.env.VERIFY_BASE + "...HEAD"]] : []),
]) {
  const result = spawnSync("git", ["diff", "--check", ...diff], {
    stdio: "inherit",
  });
  if (result.status !== 0) process.exit(1);
}
