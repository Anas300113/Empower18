import { describe, expect, it } from "vitest";
import { formatDeadlineCountdown, isDeadlineUrgent } from "@shared/deadlines";
import { authRedirectPath, safeInternalPath } from "@shared/redirects";
import {
  createRequestRateLimiter,
  requestClientKey,
  supabaseConnectSources,
} from "./_core/security";

describe("server security primitives", () => {
  it("allows Supabase HTTPS and realtime websocket origins in connect-src", () => {
    expect(supabaseConnectSources("https://project.supabase.co")).toEqual([
      "https://project.supabase.co",
      "wss://project.supabase.co",
    ]);
    expect(supabaseConnectSources("not-a-url")).toEqual([]);
  });

  it("uses Express's proxy-normalized IP before the socket address", () => {
    expect(
      requestClientKey({
        ip: "203.0.113.20",
        socket: { remoteAddress: "10.0.0.4" },
      } as never)
    ).toBe("203.0.113.20");
  });

  it("limits a client and removes expired windows during cleanup", () => {
    let now = 0;
    const limiter = createRequestRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      cleanupEvery: 1,
      now: () => now,
    });

    expect(limiter.check("client")).toMatchObject({ allowed: true, remaining: 1 });
    expect(limiter.check("client")).toMatchObject({ allowed: true, remaining: 0 });
    expect(limiter.check("client")).toMatchObject({ allowed: false, remaining: 0 });
    now = 60_000;
    expect(limiter.check("other")).toMatchObject({ allowed: true });
    expect(limiter.size()).toBe(1);
  });
});

describe("student-facing deadline and redirect helpers", () => {
  const now = new Date("2026-12-09T12:00:00.000Z");

  it("calculates urgency from the timestamp rather than rendered copy", () => {
    expect(formatDeadlineCountdown("2026-12-11T12:00:00.000Z", now)).toBe("Closes in 2 days");
    expect(isDeadlineUrgent("2026-12-11T12:00:00.000Z", now)).toBe(true);
    expect(isDeadlineUrgent("2026-12-12T12:00:00.000Z", now)).toBe(false);
    expect(formatDeadlineCountdown("2026-12-08T12:00:00.000Z", now)).toBe("Closed");
  });

  it("preserves only same-origin internal auth destinations", () => {
    expect(authRedirectPath("?next=%2Fapp%2Ftracker")).toBe("/app/tracker");
    expect(safeInternalPath("https://evil.example/phishing")).toBe("/app");
    expect(safeInternalPath("//evil.example/phishing")).toBe("/app");
    expect(safeInternalPath("/app/explore?q=Warwick#results")).toBe(
      "/app/explore?q=Warwick#results"
    );
  });
});
