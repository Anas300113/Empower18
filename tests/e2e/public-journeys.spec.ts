import { expect, test } from "@playwright/test";
import { getViolations, injectAxe } from "axe-playwright";
import { checkPublicRedirects } from "../public-redirects";

test("public aliases preserve queries on Nitro", async ({ request }) => {
  await checkPublicRedirects(request);
});

test("employer intake stays closed without configured verification", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", req => {
    if (req.url().includes("challenges.cloudflare.com"))
      requests.push(req.url());
  });
  await page.goto("/");
  await page.getByRole("link", { name: "Submit an opportunity" }).click();
  await expect(
    page.getByText("Employer submissions are currently unavailable.")
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Send for review" })
  ).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("employer must confirm permission before sending a checked form", async ({
  page,
}) => {
  await page.route("https://challenges.cloudflare.com/**", route =>
    route.fulfill({
      contentType: "application/javascript",
      body: 'window.turnstile={render:(node,options)=>{options.callback("test");return "id"},remove:()=>{}}',
    })
  );
  await page.route("**/api/trpc/*intake.config*", async route => {
    const response = await route.fetch();
    const results = await response.json();
    const calls = new URL(route.request().url()).pathname
      .split("/")
      .pop()!
      .split(",");
    results[calls.indexOf("intake.config")] = {
      result: { data: { json: { siteKey: "test" } } },
    };
    await route.fulfill({ response, json: results });
  });
  await page.route("**/api/trpc/intake.submit*", route =>
    route.fulfill({
      json: [{ result: { data: { json: { received: true } } } }],
    })
  );
  await page.goto("/submit-opportunity");
  for (const [label, value] of Object.entries({
    "Employer name": "Test",
    "Business email": "private@example.test",
    "Job title": "Test",
    Description: "Browser test",
    "UK location": "York",
    "Minimum age": "16",
    "Maximum age": "18",
    "Application deadline": new Date(Date.now() + 86400000)
      .toISOString()
      .slice(0, 16),
    "Original listing URL": "https://jobs.example.test/test",
    "Application URL": "https://apply.example.test/test",
  })) {
    await page.getByLabel(label).fill(value);
  }
  const send = page.getByRole("button", { name: "Send for review" });
  await send.click();
  const permission = page.getByLabel(/I have permission/);
  await expect(permission).toBeFocused();
  await permission.press("Space");
  const sent = page.waitForRequest("**/api/trpc/intake.submit*");
  await send.click();
  expect((await sent).postDataJSON()["0"].json).toMatchObject({
    permissionConfirmed: true,
    listing: { minAge: 16, maxAge: 18 },
  });
  await expect(page.getByText(/Received for review/)).toBeVisible();
});

test.describe("public student journeys", () => {
  test("monitoring stays dormant until enabled and only sends an error category", async ({
    page,
    request,
    context,
    baseURL,
  }) => {
    const disabled = await request.post("/api/monitoring", {
      headers: { "X-E18-Error": "script", "sec-fetch-site": "same-origin" },
    });
    expect(disabled.status()).toBe(404);
    const reports: string[] = [];
    page.on("request", outgoing => {
      if (outgoing.url().endsWith("/api/monitoring"))
        reports.push(outgoing.url());
    });
    await context.addCookies([
      { name: "sessionMarker", value: "private", url: baseURL! },
    ]);
    await page.goto("/app/explore?q=private");
    await expect(page.getByLabel("Search openings")).toHaveValue("private");
    const trigger = () =>
      page.evaluate(() => {
        window.dispatchEvent(
          new ErrorEvent("error", {
            message: "private@example.invalid",
            filename: location.href,
            error: new Error("private details"),
          })
        );
      });
    await trigger();
    await page.route("**/api/trpc/**", async route => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), "X-E18-Reporting": "1" },
      });
    });
    await page.reload();
    await expect(page.getByLabel("Search openings")).toHaveValue("private");
    await page.waitForLoadState("networkidle");
    expect(reports).toHaveLength(0);
    await page.unrouteAll({ behavior: "wait" });
    const sent = page.waitForResponse("**/api/monitoring");
    await trigger();
    const report = (await sent).request();
    expect(report.url()).toBe(baseURL + "/api/monitoring");
    expect(report.method()).toBe("POST");
    expect(report.postData()).toBeNull();
    const headers = await report.allHeaders();
    expect(headers["x-e18-error"]).toBe("script");
    expect(headers["sec-fetch-site"]).toBe("same-origin");
    for (const key of ["cookie", "authorization", "referer"])
      expect(headers[key]).toBeUndefined();
    expect(JSON.stringify(headers)).not.toContain("private");
  });

  test("Nitro rejects anonymous calendar downloads", async ({ request }) => {
    const response = await request.get("/api/calendar.ics");
    expect(response.status()).toBe(401);
    expect(response.headers()["cache-control"]).toContain("no-store");
  });

  test("public HTML contains route content and metadata without JavaScript", async ({
    browser,
  }) => {
    const page = await browser.newPage({ javaScriptEnabled: false });
    try {
      for (const [path, heading, title] of [
        ["/", "Find your next", "Find your next step after school | Empower18"],
        [
          "/app/explore?q=health",
          "Find the role.",
          "Explore published opportunities | Empower18",
        ],
        [
          "/app/guides",
          "Work experience guides",
          "Work experience guides | Empower18",
        ],
      ]) {
        expect((await page.goto(path))?.status()).toBe(200);
        await expect(page.locator("h1")).toContainText(heading);
        await expect(page).toHaveTitle(title);
        await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
          "content",
          title
        );
        await expect(page.locator('meta[name="description"]')).toHaveAttribute(
          "content",
          /.+/
        );
        await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
      }
    } finally {
      await page.close();
    }
  });

  test("unknown paths return 404 while private routes and redirects retain their shell", async ({
    request,
  }) => {
    for (const path of [
      "/404",
      "/unknown",
      "/app/unknown",
      "/app/tracker/missing",
      "/app/opening/invalid",
      "/app/opening/id/extra",
    ]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(404);
      expect(await response.text()).toContain("noindex,follow");
      expect((await request.head(path)).status(), path).toBe(404);
    }
    for (const path of [
      "/signin",
      "/app",
      "/app/tracker",
      "/admin/diagnostics",
      "/opportunities/abc",
      "/support",
    ]) {
      const response = await request.get(path);
      expect(response.status(), path).toBe(200);
      expect(await response.text()).not.toContain(
        "Find your next step after school"
      );
    }
    expect((await request.get("/api/health")).status()).toBe(200);
    expect((await request.get("/assets/absent.js")).status()).toBe(404);
  });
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
    const logo = page.locator('img[src="/empower18-bear-logo.png"]').first();
    await expect(logo).toBeVisible();
    await expect
      .poll(() =>
        logo.evaluate(image => (image as HTMLImageElement).naturalWidth)
      )
      .toBeGreaterThan(0);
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

  test("guest display settings survive blocked storage writes", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const save = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === "e18-calm-mode" || key === "e18-large-text")
          throw new DOMException("Storage full", "QuotaExceededError");
        save.call(this, key, value);
      };
    });
    await page.goto("/app/profile");
    for (const label of [/Calm mode/, /Larger text/]) {
      const toggle = page.getByLabel(label);
      await toggle.check();
      await expect(toggle).toBeEnabled();
      await expect(toggle).toBeChecked();
    }
    await expect(page.locator("html.calm-mode.large-text")).toHaveCount(1);
  });

  test("landing route tiles open Explore with supported filters", async ({
    page,
  }) => {
    const tiles = [
      ["Apprenticeships", "route", "Apprenticeship"],
      ["University", "route", "University"],
      ["Internships", "type", "internship"],
      ["Jobs", "route", "Employment"],
      ["Graduate roles", "q", "graduate"],
    ] as const;

    for (const [label, key, value] of tiles) {
      await page.goto("/");
      await page.getByRole("button", { name: new RegExp(label, "i") }).click();
      await expect(page).toHaveURL(/\/app\/explore\?/);
      await expect
        .poll(() => new URL(page.url()).searchParams.get(key))
        .toBe(value);
    }
  });

  test("guests must sign in before opening UCAS drafts", async ({ page }) => {
    expect((await page.goto("/app/ucas"))?.status()).toBe(200);
    await expect(page).toHaveURL(/\/signin\?next=%2Fapp%2Fucas$/);
    await expect(page.getByLabel("Email address")).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Draft name" })).toHaveCount(
      0
    );
  });

  test("unsupported letter and nested UCAS paths show not-found", async ({
    page,
  }) => {
    for (const path of ["/app/letter", "/app/ucas/missing"]) {
      expect((await page.goto(path))?.status()).toBe(404);
      await expect(
        page.getByRole("heading", { name: "Page not found" })
      ).toBeVisible();
    }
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

  test("all six workspace tabs fit within the mobile and tablet navigation bar", async ({
    page,
  }) => {
    for (const width of [390, 768]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/app/explore");
      const tabs = page.locator(".mobile-tabs .mobile-tab");
      await expect(tabs).toHaveCount(6);

      const layout = await page.evaluate(() => {
        const bar = document.querySelector<HTMLElement>(".mobile-tabs");
        if (!bar) return null;
        const barRect = bar.getBoundingClientRect();
        const gridColumnCount = getComputedStyle(bar)
          .gridTemplateColumns.split(" ")
          .filter(Boolean).length;
        const visible = (element: HTMLElement) => {
          const style = getComputedStyle(element);
          const rect = element.getBoundingClientRect();
          return (
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            Number(style.opacity) > 0 &&
            rect.width > 0 &&
            rect.height > 0
          );
        };
        const rects = Array.from(
          bar.querySelectorAll<HTMLElement>(".mobile-tab")
        ).map(tab => {
          const rect = tab.getBoundingClientRect();
          const label = tab.querySelector<HTMLElement>("small");
          return {
            visible: visible(tab) && Boolean(label && visible(label)),
            left: rect.left,
            right: rect.right,
            top: rect.top,
            bottom: rect.bottom,
          };
        });
        return {
          bar: {
            left: barRect.left,
            right: barRect.right,
            top: barRect.top,
            bottom: barRect.bottom,
          },
          rects,
          gridColumnCount,
          viewportWidth: document.documentElement.clientWidth,
          viewportHeight: document.documentElement.clientHeight,
        };
      });

      expect(
        layout,
        `navigation bar should exist at ${width}px`
      ).not.toBeNull();
      if (!layout) continue;
      expect(layout.rects.every(tab => tab.visible)).toBe(true);
      expect(layout.gridColumnCount).toBe(5);
      expect(
        layout.rects
          .slice(0, 5)
          .every(tab => Math.abs(tab.top - layout.rects[0].top) < 1)
      ).toBe(true);
      expect(layout.rects[5].top).toBeGreaterThan(layout.rects[0].top);
      expect((layout.rects[5].left + layout.rects[5].right) / 2).toBeCloseTo(
        (layout.bar.left + layout.bar.right) / 2,
        0
      );
      for (const tab of layout.rects) {
        expect(tab.left).toBeGreaterThanOrEqual(layout.bar.left);
        expect(tab.right).toBeLessThanOrEqual(layout.bar.right);
        expect(tab.left).toBeGreaterThanOrEqual(0);
        expect(tab.right).toBeLessThanOrEqual(layout.viewportWidth);
        expect(tab.top).toBeGreaterThanOrEqual(layout.bar.top);
        expect(tab.bottom).toBeLessThanOrEqual(layout.bar.bottom);
        expect(tab.top).toBeGreaterThanOrEqual(0);
        expect(tab.bottom).toBeLessThanOrEqual(layout.viewportHeight);
      }
      for (let first = 0; first < layout.rects.length; first += 1) {
        for (
          let second = first + 1;
          second < layout.rects.length;
          second += 1
        ) {
          const a = layout.rects[first];
          const b = layout.rects[second];
          const overlaps =
            a.left < b.right &&
            a.right > b.left &&
            a.top < b.bottom &&
            a.bottom > b.top;
          expect(
            overlaps,
            `tabs ${first} and ${second} overlap at ${width}px`
          ).toBe(false);
        }
      }
    }
  });

  test("Explore search and sort stay in the URL and browser history", async ({
    page,
  }) => {
    // An empty catalogue intentionally replaces out-of-range pages with page 1.
    await page.route("**/api/trpc/opportunities.list?*", async route => {
      const url = new URL(route.request().url());
      const { page: current, pageSize } = JSON.parse(
        url.searchParams.get("input")!
      )["0"].json;
      await route.fulfill({
        json: [
          {
            result: {
              data: {
                json: {
                  items: [
                    {
                      id: "00000000-0000-4000-8000-000000000001",
                      title: "History fixture",
                      type: "internship",
                    },
                  ],
                  total: 3 * pageSize + 1,
                  page: current,
                  pageSize,
                },
              },
            },
          },
        ],
      });
    });
    await page.goto("/app/explore?utm_source=e2e&q=career&page=4&sort=newest");
    await expect(page.getByText("Page 4 of 4")).toBeVisible();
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

  test("keyboard navigation moves focus to the new route main region", async ({
    page,
  }) => {
    await page.goto("/");
    const browse = page.getByRole("button", { name: /browse pathways/i });
    await browse.focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/app\/explore$/);
    await expect(page.locator(".app-shell .main-content")).toBeFocused();
    await expect(
      page.getByRole("heading", { name: /find the role/i })
    ).toBeVisible();
  });

  test("private workspace navigation clears public canonical metadata", async ({
    page,
  }) => {
    await page.goto("/app/explore");
    await expect(page).toHaveTitle(/Explore published opportunities/);
    await page.goto("/app/tracker");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex,follow"
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator('meta[property="og:url"]')).toHaveCount(0);
    await expect(page.locator("#e18-opportunity-jsonld")).toHaveCount(0);
  });

  test("unavailable opportunity details keep their noindex metadata", async ({
    page,
  }) => {
    await page.goto("/app/opening/00000000-0000-4000-8000-000000000000");
    await expect(page).toHaveTitle("Opportunity unavailable | Empower18");
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      "noindex,follow"
    );
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(0);
    await expect(page.locator("#e18-opportunity-jsonld")).toHaveCount(0);
  });

  test("robots policy excludes private workspace paths and permits public content", async ({
    page,
  }) => {
    const response = await page.request.get("/robots.txt");
    expect(response.ok()).toBeTruthy();
    const robots = await response.text();
    expect(robots).toContain("Disallow: /app/");
    expect(robots).toContain("Allow: /app/explore");
    expect(robots).toContain("Allow: /app/opening/");
  });

  test("mobile Guides with published content has no serious or critical axe violations", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.route("**/api/trpc/resources.list?*", async route => {
      const guideResponse = {
        result: {
          data: {
            json: [
              {
                id: "guide",
                kind: "career",
                title: "Planning your next step",
                summary: "Read the course requirements.",
                officialUrl: "https://example.test/guide",
                reviewedAt: "2026-01-01T00:00:00Z",
              },
            ],
          },
        },
      };
      await route.fulfill({ json: [guideResponse] });
    });
    await page.goto("/app/guides");
    await expect(
      page.getByRole("heading", { name: "Planning your next step" })
    ).toBeVisible();
    await injectAxe(page);
    const issues = await getViolations(page);
    expect(
      issues.filter(
        ({ impact }) => impact === "critical" || impact === "serious"
      )
    ).toEqual([]);
  });

  test("Explore has no serious or critical axe violations", async ({
    page,
  }) => {
    await page.goto("/app/explore");
    await injectAxe(page);
    const violations = await getViolations(page);
    expect(
      violations.filter(
        ({ impact }) => impact === "critical" || impact === "serious"
      )
    ).toEqual([]);
  });
});
