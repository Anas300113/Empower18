import { randomUUID } from "node:crypto";
import { checkPublicRedirects } from "../public-redirects";
import { createServer } from "node:http";
import { once } from "node:events";
import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";
import { disposableUrl } from "../../server/_tests/helpers/disposable-url";

const sql = postgres(disposableUrl(process.env.TEST_DATABASE_URL));
const source = randomUUID();
const listing = randomUUID();
const title = "Local training " + listing.slice(0, 8);
const users = [
  "first",
  "second",
  "admin",
  "display",
  "retry",
  "dates",
  "ucas",
  "intake-admin",
].map(name => ({
  id: randomUUID(),
  email: name + "-" + randomUUID() + "@example.test",
  aud: "authenticated",
  user_metadata: {},
  app_metadata: {},
}));
const tokens = new Map<string, (typeof users)[number]>();

// Only the hosted identity service is simulated. The built server must still
// verify the bearer via getUser, resolve roles and execute real database calls.
const identity = createServer(async (req, res) => {
  res.setHeader(
    "Access-Control-Allow-Origin",
    test.info().project.use.baseURL!
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    req.headers["access-control-request-headers"] ?? ""
  );
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Content-Type", "application/json");
  if (req.method === "OPTIONS") return res.end();
  if (
    req.url?.startsWith("/auth/v1/logout") &&
    tokens.delete(req.headers.authorization ?? "")
  ) {
    return res.writeHead(204).end();
  }
  if (req.url === "/auth/v1/user") {
    const user = tokens.get(req.headers.authorization ?? "");
    if (user) return res.end(JSON.stringify(user));
  }
  if (req.url?.startsWith("/auth/v1/token?grant_type=password")) {
    let body = "";
    for await (const chunk of req) body += chunk;
    const { email } = JSON.parse(body);
    const user = users.find(item => item.email === email);
    if (user) {
      const token = randomUUID();
      tokens.set("Bearer " + token, user);
      return res.end(
        JSON.stringify({
          access_token: token,
          token_type: "bearer",
          refresh_token: randomUUID(),
          expires_in: 3600,
          user,
        })
      );
    }
  }
  res.writeHead(401).end("{}");
});

test.beforeAll(async () => {
  identity.listen(4175, "127.0.0.1");
  await once(identity, "listening");
  for (const user of users) {
    await sql`INSERT INTO auth.users (id,email) VALUES (${user.id},${user.email})`;
  }
  await sql`INSERT INTO user_roles(user_id,role) VALUES (${users[2].id},'admin')`;
  await sql`INSERT INTO user_roles(user_id,role) VALUES (${users[7].id},'admin')`;
  await sql`INSERT INTO opportunity_sources(id,name,type,reliability_status,is_active)
    VALUES (${source},'Local test source','manual','healthy',true)`;
  await sql`INSERT INTO opportunities
    (id,title,description,type,status,is_published,source_id,source_record_id,canonical_url,
    external_application_url,application_deadline_at,verified_at,verified_by,verification_evidence,
    next_review_at,min_age,max_age,country_code)
    VALUES (${listing},${title},'Local training description','internship','published',true,
    ${source},${listing},${"https://example.test/" + listing},'https://example.test/apply',
    now()+interval '5 days',now(),${users[0].id},'Local test verification evidence',
    now()+interval '3 days',16,18,'GB')`;
});

test.afterAll(async () => {
  identity.close();
  try {
    await sql`DELETE FROM student_applications WHERE opportunity_id=${listing}`;
    await sql`DELETE FROM auth.users WHERE id IN ${sql(users.map(user => user.id))}`;
    await sql`DELETE FROM opportunities WHERE id=${listing}`;
    await sql`DELETE FROM opportunity_sources WHERE id=${source}`;
  } finally {
    await sql.end();
  }
});

async function signIn(page: Page, index: number, destination: string) {
  await page.goto("/signin?next=" + encodeURIComponent(destination));
  await page.getByLabel("Email address").fill(users[index].email);
  await page.getByLabel("Password", { exact: true }).fill(randomUUID());
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(destination + "$"));
}

async function download(page: Page) {
  const event = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download my data" }).click();
  const file = await event;
  expect(file.suggestedFilename()).toMatch(
    /^empower18-account-export-.*\.json$/
  );
  const stream = await file.createReadStream();
  let content = "";
  stream.setEncoding("utf8");
  for await (const chunk of stream) content += chunk;
  return JSON.parse(content);
}

test("admin intake previews a partner CSV before writing an unpublished listing @private-data", async ({
  page,
}) => {
  const source = randomUUID();
  const future = new Date(Date.now() + 86400000).toISOString();
  await sql`INSERT INTO opportunity_sources(id,name,type,is_active,reliability_status,rights_holder_name,permission_evidence_reference,permission_granted_at,republishing_permission_evidence,approved_domains,approved_recruitment_provider_domains) VALUES (${source},${source},'manual',true,'healthy','Test','ref',now(),'test permission',ARRAY['jobs.example.test'],ARRAY['apply.example.test'])`;
  try {
    await signIn(page, 7, "/admin");
    await page.getByRole("link", { name: "Listing intake" }).click();
    await page.getByLabel("Permitted source").selectOption(source);
    await page
      .getByLabel("Verification evidence")
      .fill("Disposable browser verification evidence");
    await page.getByLabel("Next review").fill(future.slice(0, 16));
    const csv =
      "reference,employer,title,description,type,location,minAge,maxAge,deadline,canonicalUrl,applicationUrl\n" +
      [
        source,
        "Test",
        source,
        "Browser test",
        "internship",
        "York",
        16,
        18,
        future,
        "https://jobs.example.test/" + source,
        "https://apply.example.test/" + source,
      ].join(",");
    await page.getByLabel("Partner file").setInputFiles({
      name: "test.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(csv),
    });
    const check = page.getByLabel(/I verified each/);
    await check.focus();
    await check.press("Space");
    await page.getByRole("button", { name: "Run dry run" }).click();
    await expect(page.getByText(/Dry run passed/)).toBeVisible();
    expect(
      await sql`SELECT id FROM opportunities WHERE source_id=${source}`
    ).toHaveLength(0);
    await page.getByRole("button", { name: "Import verified rows" }).click();
    await expect(
      page.getByText(/1 imported for publication review/)
    ).toBeVisible();
    await expect(
      page
        .getByRole("article")
        .filter({ hasText: source })
        .getByRole("button", { name: "Publish listing" })
    ).toBeVisible();
    expect(
      await sql`SELECT is_published,status FROM opportunities WHERE source_id=${source}`
    ).toEqual([{ is_published: false, status: "pending_review" }]);
  } finally {
    await sql`DELETE FROM admin_audit_logs WHERE target_id IN (SELECT id FROM opportunities WHERE source_id=${source})`;
    await sql`DELETE FROM listing_submissions WHERE source_id=${source}`;
    await sql`DELETE FROM opportunities WHERE source_id=${source}`;
    await sql`DELETE FROM opportunity_sources WHERE id=${source}`;
  }
});

test("public aliases preserve queries on Express", async ({ request }) => {
  await checkPublicRedirects(request);
});

test("guest navigation to private tracking requires sign-in", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/explore?q=graduate");
  await expect(page.getByLabel("Search openings")).toHaveValue("graduate");
  await page
    .getByRole("navigation", { name: "Main tabs" })
    .getByRole("button", { name: "Tracker" })
    .click();
  await expect(page).toHaveURL(/\/signin\?next=%2Fapp$/, { timeout: 20000 });
  await expect(page.getByLabel("Email address")).toBeVisible();
});

test("mobile navigation keeps focus and history when a screen loads late", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let release!: () => void;
  const delay = new Promise<void>(resolve => {
    release = resolve;
  });
  await page.route(/\/Goals-[^/]+\.js$/, async route => {
    await delay;
    await route.continue();
  });
  await signIn(page, 1, "/app/explore");
  await page.goto("/app/explore?q=graduate");
  const tabs = page.getByRole("navigation", { name: "Main tabs" });
  const goals = tabs.getByRole("button", { name: "Goals" });
  await expect(page.locator(".search-field input")).toHaveValue("graduate");
  try {
    await goals.click();
    await expect(goals).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("main")).toBeFocused();
    await tabs.getByRole("button", { name: "Tracker" }).click();
    await expect(
      page.getByRole("heading", { name: "Opportunity tracker" })
    ).toBeVisible();
  } finally {
    release();
  }
  await page.goBack();
  await expect(page.getByLabel("Goal title")).toBeVisible();
  await expect(goals).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(page.locator(".search-field input")).toHaveValue("graduate");
  await expect(page).toHaveURL(/\/app\/explore\?q=graduate$/);
  await page.goForward();
  await expect(page.getByLabel("Goal title")).toBeVisible();
});

test("monitor probes distinguish liveness from a published catalogue", async ({
  request,
}) => {
  const live = await request.get("/api/health");
  expect(live.status()).toBe(200);
  expect(await live.json()).toEqual({ status: "ok" });
  const response = await request.get("/api/trpc/opportunities.summary");
  expect(response.status()).toBe(200);
  expect(response.headers()["x-e18-reporting"]).toBeUndefined();
  expect((await response.json()).result.data.json.total).toBeGreaterThan(0);
  expect((await request.post("/api/monitoring")).status()).toBe(404);
});

test("Express serves published details and rejects unavailable pages", async ({
  request,
}) => {
  const page = await request.get("/app/guides");
  expect(page.status()).toBe(200);
  expect(await page.text()).toContain("<h1>Work experience guides</h1>");
  expect((await request.get("/app/explore?page=2")).status()).toBe(200);
  expect((await request.get("/app/absent")).status()).toBe(404);
  const path = "/app/opening/" + listing;
  expect((await request.get(path)).status()).toBe(200);
  expect(
    (
      await request.get("/app/opening/00000000-0000-4000-8000-000000000000")
    ).status()
  ).toBe(404);
  await sql`UPDATE opportunities SET is_published=false WHERE id=${listing}`;
  try {
    const response = await request.get(path);
    expect(response.status()).toBe(404);
    expect(await response.text()).not.toContain(title);
  } finally {
    await sql`UPDATE opportunities SET is_published=true WHERE id=${listing}`;
  }
});

test("guests can browse public screens without requesting private data", async ({
  page,
}) => {
  const privateRequests: string[] = [];
  page.on("request", request => {
    const route = new URL(request.url()).pathname;
    if (!route.startsWith("/api/trpc/")) return;
    for (const procedure of route.slice("/api/trpc/".length).split(",")) {
      if (
        [
          "notifications.list",
          "opportunities.savedList",
          "opportunities.isSaved",
        ].includes(procedure)
      )
        privateRequests.push(procedure);
    }
  });

  await page.goto("/app/explore");
  const result = page.locator(".opening-row-title").filter({ hasText: title });
  await expect(result).toBeVisible();
  await page
    .getByRole("button", { name: "Save " + title, exact: true })
    .click();
  await expect(page.getByText("Sign in to save opportunities.")).toBeVisible();
  await result.click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  const guides = page.waitForResponse(response =>
    new URL(response.url()).pathname.includes("resources.list")
  );
  await page.goto("/app/guides");
  expect((await guides).ok()).toBe(true);
  await expect(
    page.getByRole("heading", { name: "Work experience guides" })
  ).toBeVisible();
  await expect(page).toHaveURL(/\/app\/guides$/);
  expect(privateRequests).toEqual([]);
});

test("onboarding, bookmark, tracker, goals, alerts and account export stay private", async ({
  page,
  browser,
  baseURL,
}) => {
  await signIn(page, 0, "/onboarding");
  await page.getByLabel(/What should we call you/).fill("Local Student");
  await expect(page.getByLabel(/Which age group/)).toHaveValue(
    "Prefer not to say"
  );
  const next = page.getByRole("button", { name: "Continue" });
  await next.click();
  await page.getByRole("button", { name: "Technology" }).click();
  await next.click();
  await page.getByRole("button", { name: /Apprenticeship/ }).click();
  await next.click();
  await page.getByRole("button", { name: "See my starting point" }).click();
  await expect(page).toHaveURL(/\/app$/);
  const nav = page.getByRole("navigation", { name: "Student navigation" });
  await nav.getByRole("button", { name: "Explore" }).click();
  await expect(
    page.locator(".opening-row-title").filter({ hasText: title })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Save " + title, exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Remove " + title })
  ).toBeVisible();
  await page.locator(".opening-row-title").filter({ hasText: title }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await page
    .getByRole("button", { name: "Add to application tracker" })
    .click();
  await expect(
    page.getByText("Added to your private application tracker.")
  ).toBeVisible();
  await nav.getByRole("button", { name: "Tracker" }).click();
  const stage = page.getByLabel("Stage for " + title);
  for (const [value, column] of [
    ["interested", "Saved"],
    ["started", "Preparing"],
    ["submitted", "Applied"],
    ["interview", "Interview"],
    ["offer", "Offer"],
    ["rejected", "Rejected"],
    ["withdrawn", "Withdrawn"],
    ["under_review", "Applied"],
  ]) {
    if (value !== "interested") {
      const changed = page.waitForResponse(
        response =>
          response.url().includes("applications.updateStage") &&
          response.request().method() === "POST"
      );
      await stage.selectOption(value);
      expect((await changed).ok()).toBe(true);
    }
    const group = page.locator(".tracker-column").filter({
      has: page.getByRole("heading", { name: column, exact: true }),
    });
    await expect(group.getByLabel("Stage for " + title)).toHaveValue(value);
  }
  await expect(
    page.getByText("Application stage updated.").last()
  ).toBeVisible();
  await page.reload();
  await expect(stage).toHaveValue("under_review");
  await nav.getByRole("button", { name: "Goals" }).click();
  await page.getByLabel("Goal title").fill("Practice " + title);
  await page.getByRole("button", { name: "Save goal", exact: true }).click();
  await expect(
    page.getByText("Practice " + title, { exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Open alerts" }).click();
  await expect(page.getByLabel("Email updates unavailable")).toBeDisabled();
  await page
    .getByRole("button", { name: "Open profile", exact: true })
    .first()
    .click();
  await page.getByLabel(/Larger text/).check();
  await expect(page.getByLabel(/Larger text/)).toBeEnabled();
  await expect(page.locator("html")).toHaveClass(/large-text/);
  expect(
    await page.evaluate(() => localStorage.getItem("e18-large-text"))
  ).toBeNull();
  const data = await download(page);
  expect(data.displayPreferences).toEqual([
    { userId: users[0].id, calmMode: false, largeText: true },
  ]);
  expect(data.profile[0].displayName).toBe("Local Student");
  expect(data.studentProfile[0].ageBand).toBe("Prefer not to say");
  expect(data.savedOpportunities[0].opportunityId).toBe(listing);
  expect(data.applications[0].stage).toBe("under_review");
  expect(data.pathwayPlans[0].title).toBe("Practice " + title);
  const other = await browser.newPage({ baseURL });
  try {
    await signIn(other, 1, "/app/profile");
    const second = await download(other);
    expect(second.applications).toEqual([]);
    expect(second.pathwayPlans).toEqual([]);
    expect(second.savedOpportunities).toEqual([]);
    expect(JSON.stringify(second)).not.toContain(users[0].id);
    expect(second.displayPreferences).toEqual([]);
  } finally {
    await other.close();
  }
});

test("private tracker notes, personal dates and calendar export on mobile @private-data", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await sql`INSERT INTO student_applications (id,user_id,opportunity_id)
    VALUES (${randomUUID()},${users[5].id},${listing})`;
  await signIn(page, 5, "/app/tracker");
  const open = page.getByRole("button", { name: "Notes and dates" });
  await open.press("Enter");
  const dialog = page.getByRole("dialog", { name: title });
  const notes = dialog.getByLabel("Private notes");
  await notes.fill("Private question for my adviser");
  await dialog.getByRole("button", { name: "Save note" }).click();
  await expect(dialog.getByText("Note saved.")).toBeVisible();
  await dialog.getByLabel("Date type").selectOption("custom");
  await dialog.getByLabel("Custom label").fill("Open evening");
  await dialog.getByLabel("Date", { exact: true }).fill("2099-06-15");
  await dialog.getByRole("button", { name: "Add date" }).click();
  await expect(dialog.getByText("Open evening", { exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();

  async function calendar() {
    const pending = page.waitForEvent("download");
    await page
      .getByRole("button", { name: "Download calendar (.ics)" })
      .click();
    const file = await pending;
    expect(file.suggestedFilename()).toBe("empower18-tracker.ics");
    let text = "";
    const stream = await file.createReadStream();
    stream.setEncoding("utf8");
    for await (const chunk of stream) text += chunk;
    return text;
  }
  const first = await calendar();
  expect(first).toContain("DTSTART;VALUE=DATE:20990615");
  expect(first).toContain("SUMMARY:Open evening");
  expect(first).not.toContain("Private question");
  const uid = first.match(/^UID:.+/m)?.[0];
  expect(uid).toBeTruthy();
  await page.reload();
  await open.click();
  await expect(notes).toHaveValue("Private question for my adviser");
  await dialog.getByRole("button", { name: "Edit", exact: true }).click();
  await dialog.getByLabel("UK time").fill("18:30");
  await dialog.getByRole("button", { name: "Save date", exact: true }).click();
  await expect(dialog.getByText(/18:30 UK time/)).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  const second = await calendar();
  expect(second).toContain(uid);
  expect(second).toContain("DTSTART:20990615T173000Z");
  for (const path of ["/app/home", "/app/alerts"]) {
    await page.goto(path);
    await expect(
      page.getByRole("region", { name: "Upcoming personal dates" })
    ).toContainText("Open evening");
  }
  const authorization = "Bearer " + randomUUID();
  tokens.set(authorization, users[1]);
  const other = await request.get("/api/calendar.ics", {
    headers: { authorization },
  });
  expect(other.status()).toBe(204);
  expect(await other.text()).toBe("");
  tokens.set(authorization, users[2]);
  expect(
    (
      await request.get("/api/calendar.ics", { headers: { authorization } })
    ).status()
  ).toBe(403);
  tokens.delete(authorization);
  await page.getByRole("button", { name: "Manage dates in Tracker" }).click();
  await open.click();
  page.once("dialog", prompt => prompt.accept());
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(dialog.getByText("Date deleted.")).toBeVisible();
  await expect(dialog.getByText("Open evening", { exact: true })).toHaveCount(
    0
  );
});

test("display preferences migrate once and follow the account across devices @private-data", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto("/");
  await page.evaluate(() => {
    localStorage.setItem("e18-calm-mode", "true");
    localStorage.setItem("e18-large-text", "false");
    localStorage.setItem("unrelated", "kept");
  });
  await page.reload();
  await expect(page.locator("html")).toHaveClass(/calm-mode/);
  await signIn(page, 3, "/app/profile");
  await expect(page.getByLabel(/Calm mode/)).toBeChecked();
  await expect(page.getByLabel(/Larger text/)).not.toBeChecked();
  expect(
    await page.evaluate(() =>
      ["e18-calm-mode", "e18-large-text", "unrelated"].map(key =>
        localStorage.getItem(key)
      )
    )
  ).toEqual([null, null, "kept"]);
  const refresh = "**/api/trpc/*profile.displayPreferences*";
  let release!: () => void;
  const hold = new Promise<void>(resolve => {
    release = resolve;
  });
  let captured!: () => void;
  const ready = new Promise<void>(resolve => {
    captured = resolve;
  });
  await page.route(refresh, async route => {
    const response = await route.fetch();
    captured();
    await hold;
    await route.fulfill({ response });
  });
  await page.evaluate(() =>
    window.dispatchEvent(new Event("visibilitychange"))
  );
  await ready;
  try {
    await page.getByLabel(/Larger text/).check();
    await expect(page.getByLabel(/Larger text/)).toBeEnabled();
  } finally {
    release();
    await page.unrouteAll({ behavior: "wait" });
  }
  await expect(page.getByLabel(/Larger text/)).toBeChecked();
  const other = await browser.newPage({ baseURL });
  try {
    await other.goto("/");
    await other.evaluate(() => localStorage.setItem("e18-calm-mode", "false"));
    await signIn(other, 3, "/app/profile");
    await expect(other.getByLabel(/Calm mode/)).toBeChecked();
    await expect(other.getByLabel(/Larger text/)).toBeChecked();
    await expect(page.getByLabel(/Larger text/)).toBeChecked();
    await page.goto("/app/guides");
    await expect(page.locator("html")).toHaveClass(/large-text/);
    await expect(page.locator("html")).toHaveClass(/calm-mode/);
    expect(
      await other.evaluate(() => localStorage.getItem("e18-calm-mode"))
    ).toBeNull();
    await other.getByLabel(/Calm mode/).uncheck();
    await expect(other.getByLabel(/Calm mode/)).toBeEnabled();
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/large-text/);
    await expect(page.locator("html")).not.toHaveClass(/calm-mode/);
  } finally {
    await other.close();
  }
});

test("a failed import keeps browser settings and a failed save rolls back @private-data", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("e18-large-text", "true"));
  const importRoute = "**/api/trpc/*importDisplayPreferences*";
  await page.route(importRoute, route => route.abort());
  await signIn(page, 4, "/app/profile");
  await expect(
    page.getByText(/could not load your display preferences/)
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("e18-large-text"))
  ).toBe("true");
  await page.unroute(importRoute);
  await page.getByRole("button", { name: "Try again", exact: true }).click();
  await expect(page.getByLabel(/Larger text/)).toBeChecked();
  expect(
    await page.evaluate(() => localStorage.getItem("e18-large-text"))
  ).toBeNull();
  await page.route("**/api/trpc/*updateDisplayPreference*", route =>
    route.abort()
  );
  await page.getByLabel(/Larger text/).click();
  await expect(page.getByText(/could not save that change/)).toBeVisible();
  await expect(page.getByLabel(/Larger text/)).toBeChecked();
  await expect(page.locator("html")).toHaveClass(/large-text/);
});

test("shared provider signs out, clears local preferences and protects the admin page", async ({
  page,
}) => {
  await signIn(page, 2, "/admin");
  const button = page.getByRole("button", { name: "Sign out" });
  await expect(button).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem("e18-calm-mode", "true");
    localStorage.setItem("e18-large-text", "true");
    localStorage.setItem("unrelated", "keep");
  });
  const revoked = page.waitForResponse(
    response =>
      response.url().includes("/auth/v1/logout") &&
      response.request().method() === "POST"
  );
  await button.click();
  expect((await revoked).status()).toBe(204);
  await expect(page).toHaveURL(/\/signin\?next=%2Fadmin$/);
  expect(
    await page.evaluate(() =>
      Object.keys(localStorage).filter(key => key.startsWith("e18-"))
    )
  ).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("unrelated"))).toBe(
    "keep"
  );
  // A fresh anonymous load currently uses the default destination after the legacy redirect.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/signin\?next=%2Fapp$/);
  await signIn(page, 1, "/app/profile");
  const data = await download(page);
  expect(JSON.stringify(data)).not.toContain(users[2].id);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/app$/);
});

test("admin confirms a reason, suppresses a feed identity, closes a manual listing and can pause separately", async ({
  page,
}) => {
  const manual = randomUUID();
  const paused = randomUUID();
  const feed = randomUUID();
  const rows = [feed, manual, paused];
  try {
    for (const id of rows) {
      await sql`INSERT INTO opportunities(id,title,description,type,status,is_published,source_id,source_record_id,canonical_url,external_application_url,application_deadline_at,verified_at,verified_by,verification_evidence,next_review_at,min_age,max_age,country_code)
       VALUES (${id},${id},'Admin fixture','internship','published',true,${source},${id === feed ? id : null},${"https://example.test/" + id},'https://example.test/apply',now()+interval '5 days',now(),${users[2].id},'Local test verification evidence',now()+interval '3 days',16,18,'GB')`;
    }
    await signIn(page, 2, "/admin");
    const remove = (id: string) =>
      page.getByRole("button", {
        name: "Remove " + id + " from public listing",
      });
    let reason = "  ";
    const confirmations: string[] = [];
    page.on("dialog", async dialog => {
      if (dialog.type() === "prompt") {
        expect(dialog.message()).toContain(
          "Enter the reason for this takedown/removal (required)"
        );
        await dialog.accept(reason);
      } else {
        confirmations.push(dialog.message());
        await dialog.accept();
      }
    });
    await remove(feed).click();
    expect(confirmations).toEqual([]);
    reason = "  Retire local fixture  ";
    let release!: () => void;
    const hold = new Promise<void>(resolve => {
      release = resolve;
    });
    await page.route(
      "**/api/trpc/admin.opportunities.suppressForTakedown*",
      async route => {
        await hold;
        await route.continue();
      }
    );
    try {
      await remove(feed).click();
      await expect(remove(feed)).toBeDisabled();
      await expect(remove(feed)).toHaveAttribute("aria-busy", "true");
      await expect(remove(feed).getByRole("status")).toHaveText("Removing…");
      expect(confirmations).toHaveLength(1);
      expect(confirmations[0]).toContain("Reason: " + reason.trim());
    } finally {
      release();
    }
    await expect(remove(feed)).toHaveCount(0);
    await remove(manual).click();
    await expect(remove(manual)).toHaveCount(0);
    const row = page.locator(".admin-row").filter({ hasText: paused });
    await row.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(row.getByText("paused", { exact: true })).toHaveText("paused");
    const results =
      await sql`SELECT id,status,is_published,takedown_suppressed_at,takedown_suppression_reason FROM opportunities WHERE id IN ${sql(rows)}`;
    expect(results.find(r => r.id === feed)).toMatchObject({
      status: "closed",
      is_published: false,
      takedown_suppressed_at: expect.any(Date),
      takedown_suppression_reason: reason.trim(),
    });
    expect(results.find(r => r.id === manual)).toMatchObject({
      status: "closed",
      is_published: false,
      takedown_suppressed_at: null,
    });
    expect(results.find(r => r.id === paused)).toMatchObject({
      status: "paused",
      is_published: false,
      takedown_suppressed_at: null,
    });
  } finally {
    await sql`DELETE FROM admin_audit_logs WHERE target_id IN ${sql(rows)}`;
    await sql`DELETE FROM opportunities WHERE id IN ${sql(rows)}`;
  }
});

test("UCAS drafts autosave privately and export only complete answers @private-data", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, 6, "/app/cv");
  await page
    .getByRole("button", { name: "UCAS personal statement" })
    .press("Enter");
  await expect(page).toHaveURL(/\/app\/ucas$/);
  const name = page.getByLabel("Draft name");
  await name.fill("My design course");
  await page.getByRole("button", { name: "Create draft" }).click();
  const first = page.getByLabel(/Why do you want to study/);
  const second = page.getByLabel(/How have your qualifications/);
  const third = page.getByLabel(/What else have you done/);
  const copy = page.getByRole("button", { name: "Copy answers" });
  const print = page.getByRole("button", { name: "Print statement" });
  await expect(copy).toBeDisabled();
  await page.getByText("Guidance for question 1").press("Enter");
  await expect(page.getByText(/Describe a question/)).toBeVisible();
  const saved = page.getByText("Saved", { exact: true });
  const failedRoute = "**/api/trpc/*ucas.save*";
  await page.route(failedRoute, route => route.abort(), { times: 1 });
  const motivation = "Design ".repeat(50);
  await first.fill(motivation);
  await expect(page.getByText("Save failed", { exact: true })).toBeVisible();
  await expect(first).toHaveValue(motivation);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(saved).toBeVisible();
  const studies = "Study. ".repeat(50);
  await second.fill(studies);
  await third.fill("x".repeat(3301));
  await expect(page.getByText("4,001 / 4,000 characters used")).toBeVisible();
  await expect(copy).toBeDisabled();
  await expect(print).toBeDisabled();
  await expect(saved).toBeVisible();
  await page.reload();
  const open = page.getByRole("button", {
    name: "My design course",
    exact: true,
  });
  await open.click();
  await expect(first).toHaveValue(motivation);
  await expect(third).toHaveValue("x".repeat(3301));
  await third.fill("x".repeat(3300));
  await expect(page.getByText("4,000 / 4,000 characters used")).toBeVisible();
  await expect(saved).toBeVisible();
  await copy.click();
  await expect(page.getByText(/Answers copied/)).toBeVisible();
  const clipboard = await page.evaluate(() => navigator.clipboard.readText());
  expect(clipboard.replaceAll("\r\n", "\n")).toBe(
    [motivation, studies, "x".repeat(3300)].join("\n\n")
  );
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("article")).toContainText(motivation.trim());
  await expect(first).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  await page.setViewportSize({ width: 360, height: 800 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth
    )
  ).toBe(true);
  const other = await browser.newPage({ baseURL });
  try {
    await signIn(other, 1, "/app/ucas");
    await expect(other.getByText(/0 of 3 drafts/)).toBeVisible();
    await expect(other.getByText("My design course")).toHaveCount(0);
  } finally {
    await other.close();
  }
  await sql`UPDATE ucas_drafts SET revision=revision+1,title='Changed elsewhere' WHERE user_id=${users[6].id}`;
  await first.fill("My unsaved edit");
  await expect(
    page.getByText("Draft changed elsewhere", { exact: true })
  ).toBeVisible();
  await expect(first).toHaveValue("My unsaved edit");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Reload drafts" }).click();
  await expect(
    page.getByRole("button", { name: "Changed elsewhere", exact: true })
  ).toBeVisible();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Delete Changed elsewhere" }).click();
  await expect(page.getByText(/0 of 3 drafts/)).toBeVisible();
});

test("Build saves a private CV, Connect stays reachable and alert settings persist @private-data", async ({
  page,
}) => {
  await signIn(page, 1, "/app/home");
  const nav = page.getByRole("navigation", { name: "Student navigation" });
  await nav.getByRole("button", { name: "Build" }).click();
  await expect(page).toHaveURL(/\/app\/cv$/);
  await page.getByRole("button", { name: "Create a CV", exact: true }).click();
  const name = page.getByPlaceholder("Your name", { exact: true });
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await name.fill("Local CV Student");
  await expect(page.getByText("Saved just now", { exact: true })).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue("Local CV Student");
  await expect(page.getByLabel("Live CV preview")).toContainText(
    "Local CV Student"
  );
  await nav.getByRole("button", { name: "Connect" }).click();
  await expect(
    page.getByRole("heading", { name: "Connect", exact: true })
  ).toBeVisible();
  await page.getByRole("button", { name: "Open alerts" }).click();
  const preference = page.getByLabel(
    "Email me when opportunities go live (delivery disabled)"
  );
  await expect(preference).toBeVisible();
  await expect(preference).not.toBeChecked();
  await preference.click();
  await expect(page.getByText("Alert settings saved.")).toBeVisible();
  await expect(preference).toBeChecked();
  await page.reload();
  await expect(preference).toBeChecked();
  await expect(page.getByLabel("Email updates unavailable")).toBeDisabled();
  await nav.getByRole("button", { name: "Home" }).click();
  await expect(page).toHaveURL(/\/app\/home$/);
  await page
    .getByRole("button", { name: "Open profile", exact: true })
    .first()
    .click();
  const data = await download(page);
  expect(data.cvDocuments[0].content.contactDetails.fullName).toBe(
    "Local CV Student"
  );
  expect(data.notificationPreferences[0].opportunityGoLiveOptIn).toBe(true);
  expect(data.notificationPreferences[0].emailEnabled).toBe(false);
  await nav.getByRole("button", { name: "Build" }).click();
  await expect(name).toHaveValue("Local CV Student");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("CV deleted.")).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Create a CV", exact: true })
  ).toBeVisible();
});
