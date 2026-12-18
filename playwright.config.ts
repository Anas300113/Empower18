import { defineConfig, devices } from "@playwright/test";
import { disposableUrl } from "./server/_tests/helpers/disposable-url";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  workers: 3,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command:
      process.env.E18_VERIFY_BUILD === "1"
        ? "node .output/server/index.mjs"
        : "pnpm build:static && node .output/server/index.mjs",
    env: {
      PORT: "4173",
      HOST: "127.0.0.1",
      DATABASE_URL: process.env.TEST_DATABASE_URL ? disposableUrl(process.env.TEST_DATABASE_URL) : "",
      VITE_SUPABASE_URL: "https://example.supabase.co",
      VITE_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_e2e",
    },
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
