import { defineConfig } from "@playwright/test";
import { disposableUrl } from "./server/_tests/helpers/disposable-url";

const database = disposableUrl(process.env.TEST_DATABASE_URL);
// One loopback client would exhaust a single Express rate window. Run the
// two disjoint groups against independent servers with identical limits.
const documents = /@private-data/;
const workspace = "http://127.0.0.1:4174";
const privateData = "http://127.0.0.1:4176";
export default defineConfig({
  testDir: "./tests/integration",
  forbidOnly: true,
  workers: 1,
  timeout: 60_000,
  projects: [
    { name: "workspace", grepInvert: documents, use: { baseURL: workspace } },
    { name: "private-data", grep: documents, use: { baseURL: privateData } },
  ],
  webServer: [workspace, privateData].map(origin => ({
    command: "node dist/index.js",
    env: {
      PORT: new URL(origin).port,
      NODE_ENV: "test",
      DATABASE_URL: database,
      SUPABASE_URL: "http://127.0.0.1:4175",
      SUPABASE_SECRET_KEY: "sb_secret_" + "e2e",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_e2e",
      OPPORTUNITY_SYNC_SECRET: "",
      OPPORTUNITY_EXPIRY_SECRET: "",
    },
    url: origin + "/api/health",
    reuseExistingServer: false,
  })),
});
