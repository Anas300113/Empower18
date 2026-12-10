import { expect, test } from "@playwright/test";
import { getViolations, injectAxe } from "axe-playwright";

test.describe("public student journeys", () => {
  test("landing page offers truthful navigation without sample listing cards", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /find your next/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /browse pathways/i })).toBeVisible();
    await expect(page.getByText(/sample date · check source/i)).toHaveCount(0);
    await page.getByRole("button", { name: /browse pathways/i }).click();
    await expect(page).toHaveURL(/\/app\/explore$/);
  });

  test("public explore route renders an empty or live catalogue state", async ({ page }) => {
    await page.goto("/app/explore");
    await expect(page.getByRole("heading", { name: /find the role/i })).toBeVisible();
    await expect(page.getByText(/published opportunities|no published opportunities|loading published/i).first()).toBeVisible();
  });

  test("login preserves a safe internal destination through the legacy redirect", async ({ page }) => {
    await page.goto("/login?next=%2Fapp%2Ftracker");
    await expect(page).toHaveURL(/\/signin\?next=%2Fapp%2Ftracker$/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("legacy student routes redirect to canonical workspace routes", async ({ page }) => {
    const redirects = [
      ["/dashboard", "/app"],
      ["/opportunities", "/app/explore"],
      ["/applications", "/app/tracker"],
      ["/tools/cv", "/app/cv"],
      ["/notifications", "/app/alerts"],
      ["/settings", "/app/profile"],
    ] as const;
    for (const [legacy, canonical] of redirects) {
      await page.goto(legacy);
      await expect(page).toHaveURL(new RegExp(`${canonical.replaceAll("/", "\\/")}$`));
    }
  });

  test("public landing page has no serious axe violations", async ({ page }) => {
    await page.goto("/");
    await injectAxe(page);
    const violations = await getViolations(page);
    expect(violations.filter(({ impact }) => impact === "critical" || impact === "serious")).toEqual([]);
  });
});
