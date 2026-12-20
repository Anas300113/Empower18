import { afterEach, expect, it, vi } from "vitest";
import { createMonitor } from "./monitoring";
import { publicPlatformScript } from "./publicConfig";

const dsn = "https://example@errors.invalid/123";
const production = { NODE_ENV: "production", SENTRY_DSN: dsn } as const;
const mockIngestion = () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockImplementation(async () => new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  { SENTRY_DSN: "" },
  { SENTRY_DSN: "broken" },
  { SENTRY_DSN: "http://example@errors.invalid/123" },
  { SENTRY_DSN: "https://example@errors.invalid/123?data=x" },
  { NODE_ENV: "development" },
  { NODE_ENV: "test" },
  { VERCEL_ENV: "development" },
  { VERCEL: "1" },
] as const)(
  "does not activate in an unconfigured or unsupported environment %#",
  overrides => {
    const send = mockIngestion();
    expect(createMonitor({ ...production, ...overrides })).toBeNull();
    expect(send).not.toHaveBeenCalled();
    expect(publicPlatformScript(production)).not.toContain("errors.invalid");
  }
);

it("sends only fixed event fields through the official envelope serializer", async () => {
  const fetch = mockIngestion();
  const monitor = createMonitor({ ...production, VERCEL_ENV: "preview" })!;
  await monitor.browser("same-origin", "render", "192.0.2.90");
  await monitor.procedure("INTERNAL_SERVER_ERROR");
  await monitor.http(503, "/personal/example@example.invalid?notes=private");
  expect(fetch).toHaveBeenCalledTimes(3);
  const categories = ["render", "procedure", "http"];
  const messages = [
    "React render failed",
    "Internal API procedure error",
    "Server response failed",
  ];
  for (const [i, [address, options]] of fetch.mock.calls.entries()) {
    expect(new URL(String(address)).pathname).toBe("/api/123/envelope/");
    expect(options?.headers).toEqual({
      "Content-Type": "application/x-sentry-envelope",
    });
    expect(options?.credentials).toBe("omit");
    expect(options?.redirect).toBe("error");
    const parts = String(options?.body)
      .trim()
      .split("\n")
      .map(line => JSON.parse(line));
    expect(parts).toHaveLength(3);
    expect(parts[0]).toEqual({
      event_id: expect.any(String),
      sent_at: expect.any(String),
    });
    expect(parts[1]).toEqual({ type: "event" });
    expect(parts[2]).toEqual({
      event_id: parts[0].event_id,
      timestamp: expect.any(Number),
      platform: "javascript",
      environment: "preview",
      level: "error",
      message: messages[i],
      fingerprint: ["empower18", categories[i]],
      tags: { component: categories[i] },
    });
  }
});

it("drops unknown input, third-party submissions and expected failures before transport", async () => {
  const fetch = mockIngestion();
  const monitor = createMonitor(production)!;
  expect(await monitor.browser("cross-site", "script", "local")).toBe(403);
  expect(await monitor.browser("same-origin", "script: private", "local")).toBe(
    400
  );
  await monitor.http(401, "/app/tracker");
  await monitor.http(500, "/api/monitoring");
  await monitor.http(500, "/api/trpc/profile.me");
  await monitor.procedure("BAD_REQUEST");
  await monitor.procedure("UNAUTHORIZED");
  expect(fetch).not.toHaveBeenCalled();
});

it("bounds anonymous requests by source and event volume across sources", async () => {
  const fetch = mockIngestion();
  const monitor = createMonitor(production)!;
  for (let i = 0; i < 5; i++)
    expect(await monitor.browser("same-origin", "script", "first")).toBe(204);
  expect(await monitor.browser("same-origin", "script", "first")).toBe(429);
  for (let i = 0; i < 8; i++)
    await monitor.browser("same-origin", "script", "other" + i);
  expect(fetch).toHaveBeenCalledTimes(10);
  await monitor.procedure("INTERNAL_SERVER_ERROR");
  expect(fetch).toHaveBeenCalledTimes(11);
});

it("keeps transport failures out of application responses and logs", async () => {
  const fetch = mockIngestion();
  fetch
    .mockRejectedValueOnce(new Error("Private details"))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
  const monitor = createMonitor(production)!;
  await monitor.http(500, "/app");
  expect(await monitor.browser("same-origin", "script", "local")).toBe(204);
  expect(warning.mock.calls).toEqual([
    ["Error report delivery failed."],
    ["Error report delivery failed."],
  ]);
});
