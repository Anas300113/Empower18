import {
  browserCategories,
  type BrowserCategory,
} from "../../shared/monitoring";
import { createRequestRateLimiter } from "./security";

type Category = BrowserCategory | "procedure" | "http";

const descriptions: Record<Category, string> = {
  script: "Uncaught browser error",
  rejection: "Unhandled browser promise rejection",
  render: "React render failed",
  procedure: "Internal API procedure error",
  http: "Server response failed",
};

function configuration(env: NodeJS.ProcessEnv) {
  if (!env.SENTRY_DSN || env.NODE_ENV !== "production") return null;
  const environment = env.VERCEL_ENV ?? (env.VERCEL ? undefined : "production");
  if (environment !== "production" && environment !== "preview") return null;
  if (!URL.canParse(env.SENTRY_DSN)) return null;
  const url = new URL(env.SENTRY_DSN);
  if (
    url.protocol !== "https:" ||
    !/^[a-zA-Z0-9_-]+$/.test(url.username) ||
    url.password ||
    url.search ||
    url.hash ||
    !/^\/(?:[\w-]+\/)*\d+$/.test(url.pathname)
  )
    return null;
  return { environment, dsn: env.SENTRY_DSN };
}

export function createMonitor(env: NodeJS.ProcessEnv) {
  const config = configuration(env);
  if (!config) return null;
  const { dsn: sourceDsn, environment } = config;
  const browserLimit = createRequestRateLimiter({
    windowMs: 60_000,
    maxRequests: 5,
  });
  const budget = createRequestRateLimiter({
    windowMs: 60_000,
    maxRequests: 10,
  });

  // Construct a new event from constants. Never pass an exception, request
  // or browser-supplied event through an SDK integration or global scope.
  async function send(category: Category) {
    if (!budget.check(category).allowed) return;
    try {
      const sdk = await import("@sentry/core");
      const dsn = sdk.makeDsn(sourceDsn);
      if (!dsn) throw new Error("Invalid monitoring configuration");
      const envelope = sdk.createEventEnvelope({
        event_id: sdk.uuid4(),
        timestamp: Date.now() / 1000,
        level: "error",
        platform: "javascript",
        environment,
        message: descriptions[category],
        fingerprint: ["empower18", category],
        tags: { component: category },
      });
      const body = sdk.serializeEnvelope(envelope);
      if (typeof body !== "string") throw new Error("Binary payload refused");
      const response = await fetch(
        sdk.getEnvelopeEndpointWithUrlEncodedAuth(dsn),
        {
          method: "POST",
          headers: { "Content-Type": "application/x-sentry-envelope" },
          body,
          credentials: "omit",
          redirect: "error",
          signal: AbortSignal.timeout(2000),
        }
      );
      await response.body?.cancel();
      if (!response.ok) throw new Error("Ingestion unavailable");
    } catch {
      // Transport failures may contain credentials or network details.
      console.warn("Error report delivery failed.");
    }
  }

  return {
    procedure(code: string) {
      if (code === "INTERNAL_SERVER_ERROR") return send("procedure");
    },
    http(status: number, path: string) {
      if (
        status >= 500 &&
        !path.startsWith("/api/trpc/") &&
        path !== "/api/monitoring"
      )
        return send("http");
    },
    async browser(
      site: string | undefined,
      value: string | undefined,
      source: string
    ) {
      if (site !== "same-origin") return 403;
      const category = browserCategories.find(code => code === value);
      if (!category) return 400;
      if (!browserLimit.check(source).allowed) return 429;
      await send(category);
      return 204;
    },
  };
}

export const monitor = createMonitor(process.env);
