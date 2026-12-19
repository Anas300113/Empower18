import { relative } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { disposableUrl } from "../server/_tests/helpers/disposable-url";
import { publicPages } from "../shared/pages";

const url = disposableUrl(process.env.TEST_DATABASE_URL);
for (const name of ["DATABASE_URL", "MIGRATION_DATABASE_URL"]) {
  if (process.env[name] && process.env[name] !== url) {
    throw new Error("Refusing mismatched " + name);
  }
}
const pnpm = process.env.npm_execpath;
if (!pnpm) throw new Error("Use pnpm verify");
const env: NodeJS.ProcessEnv = {
  ...process.env,
  DATABASE_URL: url,
  MIGRATION_DATABASE_URL: url,
  VITE_SUPABASE_URL: "http://127.0.0.1:4175",
  VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_e2e",
  E18_VERIFY_BUILD: "1",
  SENTRY_DSN: "",
  TURNSTILE_SITE_KEY: "",
  TURNSTILE_SECRET_KEY: "",
  TURNSTILE_HOSTNAME: "",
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
// Nitro's Vercel preset writes to a different directory from the local server.
env.NITRO_PRESET = "vercel";
run("build:static");
const deployed = ".vercel/output/static/";
for (const { file, title } of Object.values(publicPages)) {
  const html = readFileSync(deployed + file, "utf8");
  if (!html.includes(`<title>${title}</title>`) || !html.includes("<h1")) {
    throw new Error(`Vercel output is missing pre-rendered content in ${file}`);
  }
}
const routing = JSON.parse(readFileSync(".vercel/output/config.json", "utf8"));
if (
  routing.routes.some(
    (route: { dest?: string }) => route.dest === "/index.html"
  )
) {
  throw new Error("A landing page rewrite could mask real 404 responses");
}
const logo = "empower18-bear-logo.png";
if (
  !readFileSync(deployed + logo).equals(readFileSync("client/public/" + logo))
)
  throw new Error("Vercel output is missing the original logo");
if (!readFileSync(deployed + "robots.txt", "utf8").includes("Disallow: /app/"))
  throw new Error("Vercel output is missing the workspace crawler policy");
env.NITRO_PRESET = "node-server";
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
