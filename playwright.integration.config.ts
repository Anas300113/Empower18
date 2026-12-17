import { defineConfig } from "@playwright/test";
import { disposableUrl } from "./server/_tests/helpers/disposable-url";

const database = disposableUrl(process.env.TEST_DATABASE_URL);
export default defineConfig({
  testDir: "./tests/integration",
  forbidOnly: true,
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: "http://127.0.0.1:4174",
  },
  webServer: {
    command: "node dist/index.js",
    env: {
      PORT: "4174",
      NODE_ENV: "test",
      DATABASE_URL: database,
      SUPABASE_URL: "http://127.0.0.1:4175",
      SUPABASE_SECRET_KEY: "sb_secret_" + "e2e",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_e2e",
      OPPORTUNITY_SYNC_SECRET: "",
      OPPORTUNITY_EXPIRY_SECRET: "",
    },
    url: "http://127.0.0.1:4174/api/health",
    reuseExistingServer: false,
  },
});
