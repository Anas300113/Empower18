import { defineConfig } from "vitest/config";
import path from "path";
import { disposableUrl } from "./server/_tests/helpers/disposable-url";

if (process.env.TEST_DATABASE_URL) {
  const url = disposableUrl(process.env.TEST_DATABASE_URL);
  if (process.env.DATABASE_URL && process.env.DATABASE_URL !== url)
    throw new Error("Test database mismatch");
  process.env.DATABASE_URL = url;
}

const templateRoot = path.resolve(import.meta.dirname);

export default defineConfig({
  root: templateRoot,
  resolve: {
    alias: {
      "@": path.resolve(templateRoot, "client", "src"),
      "@shared": path.resolve(templateRoot, "shared"),
      "@assets": path.resolve(templateRoot, "attached_assets"),
    },
  },
  test: {
    environment: "node",
    maxWorkers: 4,
    allowOnly: false,
    include: [
      "client/**/*.test.{ts,tsx}",
      "server/**/*.test.ts",
      "server/**/*.spec.ts",
      "shared/**/*.test.ts",
      "server/_tests/rls/rls-tests.ts",
    ],
  },
});
