import { expect, test } from "@playwright/test";
import { getViolations, injectAxe } from "axe-playwright";

test.describe("public student journeys", () => {
  test("landing page offers truthful navigation without sample listing cards", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(
      page.getByRole("heading", { name: /find your next/i })
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /browse pathways/i })
    ).toBeVisible();
    await expect(page.getByText(/sample date · check source/i)).toHaveCount(0);
    await expect(page.locator(".proof-row")).not.toContainText(
      /routes to explore|deadline tracking|for every student/i
    );
    await expect(page.getByText("Example pathways")).toHaveCount(0);
    await expect(page.locator(".proof-row strong")).toHaveAttribute(
      "aria-live",
      "polite"
    );
    await page.getByRole("button", { name: /browse pathways/i }).click();
    await expect(page).toHaveURL(/\/app\/explore$/);
  });

  test("public explore route renders an empty or live catalogue state", async ({
    page,
  }) => {
    await page.goto("/app/explore");
    await expect(
      page.getByRole("heading", { name: /find the role/i })
    ).toBeVisible();
    await expect(
      page
        .getByText(
          /published opportunities|no published opportunities|loading published/i
        )
        .first()
    ).toBeVisible();
  });

  test("Explore search and sort stay in the URL and browser history", async ({
    page,
  }) => {
    await page.goto("/app/explore?utm_source=e2e&q=career&page=4&sort=newest");
    const search = page.getByRole("textbox", { name: "Search openings" });
    const sort = page.getByRole("combobox", { name: "Sort" });
    await expect(search).toHaveValue("career");
    await expect(sort).toHaveValue("newest");

    await sort.selectOption("title");
    await expect(page).toHaveURL(/sort=title/);
    await expect(page).not.toHaveURL(/page=4/);
    await expect(page).toHaveURL(/utm_source=e2e/);

    await search.fill("designer");
    await expect(page).toHaveURL(/q=designer/);
    await expect(page).not.toHaveURL(/page=/);

    await page.goBack();
    await expect(page).toHaveURL(/sort=newest/);
    await expect(page).toHaveURL(/page=4/);
    await expect(search).toHaveValue("career");
    await page.goForward();
    await expect(page).toHaveURL(/q=designer/);
    await expect(page).toHaveURL(/sort=title/);
    await expect(search).toHaveValue("designer");
  });

  test("Explore controls fit a 360px viewport", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/app/explore");
    await expect(
      page.getByRole("heading", { name: /find the role/i })
    ).toBeVisible();
    await expect(
      page.getByRole("combobox", { name: "Opportunity type" })
    ).toBeVisible();
    const widths = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    expect(widths.content).toBeLessThanOrEqual(widths.viewport);
  });

  test("login preserves a safe internal destination through the legacy redirect", async ({
    page,
  }) => {
    await page.goto("/login?next=%2Fapp%2Ftracker");
    await expect(page).toHaveURL(/\/signin\?next=%2Fapp%2Ftracker$/);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  });

  test("legacy student routes redirect to canonical workspace routes", async ({
    page,
  }) => {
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
      await expect(page).toHaveURL(
        new RegExp(`${canonical.replaceAll("/", "\\/")}$`)
      );
    }
  });

  test("public landing page has no serious axe violations", async ({
    page,
  }) => {
    await page.goto("/");
    await injectAxe(page);
    const violations = await getViolations(page);
    expect(
      violations.filter(
        ({ impact }) => impact === "critical" || impact === "serious"
      )
    ).toEqual([]);
  });
});
