import "dotenv/config";
import express from "express";
import compression from "compression";
import helmet from "helmet";
import { intakeSiteKey } from "./turnstile";
import { randomUUID } from "crypto";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { guestSearchResponseMeta } from "./guestSearch";
import { createContext } from "./context";
import { calendarResponse } from "./calendar";
import { monitor as configuredMonitor } from "./monitoring";
import { categoryHeader, reportingHeader } from "../../shared/monitoring";
import { registerMaintenanceRoutes } from "./maintenance";
import { serveStatic, setupVite } from "./vite";
import { publicRedirect } from "../../shared/pages";
import { ENV } from "./env";
import {
  createRequestRateLimiter,
  requestClientKey,
  supabaseConnectSources,
} from "./security";

async function startServer() {
  const monitor = configuredMonitor;
  const app = express();
  const server = createServer(app);
  app.disable("x-powered-by");
  // Vercel terminates TLS and forwards the client address in X-Forwarded-For.
  // Trust only the first proxy hop used by the supported deployment target.
  app.set("trust proxy", 1);
  app.use((req, res, next) => {
    const requestId = typeof req.headers["x-request-id"] === "string" ? req.headers["x-request-id"] : randomUUID();
    res.setHeader("X-Request-ID", requestId);
    next();
  });
  const challengeOrigin = "https://challenges.cloudflare.com";
  const securityHeaders = (challenge: boolean) => helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", ...(challenge ? [challengeOrigin] : []), ...(process.env.NODE_ENV === "development" ? ["'unsafe-eval'"] : [])],
        ...(challenge ? { frameSrc: ["'self'", challengeOrigin] } : {}),
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", "data:", "https:"],
        connectSrc: [
          "'self'",
          ...supabaseConnectSources(ENV.supabaseUrl),
          ...(process.env.NODE_ENV === "development" ? ["ws:", "wss:"] : []),
        ],
        frameAncestors: ["'none'"],
      },
    },
  });
  const standard = securityHeaders(false);
  const employer = securityHeaders(true);
  app.use((req, res, next) =>
    (intakeSiteKey() && /^\/submit-opportunity\/?$/.test(req.path) ? employer : standard)(req, res, next)
  );
  app.use(compression());
  if (monitor) {
    app.post("/api/monitoring", async (req, res) => {
      const status = await monitor.browser(req.get("sec-fetch-site"), req.get(categoryHeader), requestClientKey(req));
      res.set("Cache-Control", "no-store").status(status).end();
    });
    app.use((req, res, next) => {
      // Express strips a mounted router's prefix before the finish event.
      const path = req.path;
      res.once("finish", () => void monitor.http(res.statusCode, path));
      next();
    });
  }
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ limit: "1mb", extended: true }));
  const rateLimiter = createRequestRateLimiter({
    windowMs: 60_000,
    maxRequests: 120,
  });
  app.use("/api/trpc", (req, res, next) => {
    if (monitor) res.setHeader(reportingHeader, "1");
    const result = rateLimiter.check(requestClientKey(req));
    res.setHeader("X-RateLimit-Remaining", String(result.remaining));
    if (!result.allowed)
      return res.status(429).json({ error: "Too many requests. Please try again shortly." });
    next();
  });
  app.get("/api/calendar.ics", async (req, res) => {
    const response = await calendarResponse(req.headers.authorization);
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.status(response.status).send(await response.text());
  });
  app.get("/api/health", (_req, res) =>
    res.set("Cache-Control", "no-store").json({ status: "ok" })
  );
  app.get("/api/platform/config.js", (_req, res) => {
    res
      .set("Cache-Control", "no-store")
      .type("application/javascript")
      .send(publicPlatformScript());
  });
  registerMaintenanceRoutes(app);
  // Supabase Auth handles client sign-in; createContext verifies bearer tokens
  // server-side before resolving database-backed roles.
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
      responseMeta: guestSearchResponseMeta,
      onError: ({ error }) => { void monitor?.procedure(error.code); },
    })
  );
  app.get(["/explore", "/guides"], (req, res, next) => {
    const target = publicRedirect(req.path, req.originalUrl.slice(req.path.length));
    if (!target) return next();
    res.redirect(308, target);
  });
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("Invalid PORT");
  server.on("error", error => {
    console.error("Server failed:", error.message);
    process.exit(1);
  });
  server.listen(port, process.env.NODE_ENV === "test" ? "127.0.0.1" : "0.0.0.0", () =>
    console.log(`Server listening on port ${port}`)
  );
}

startServer().catch(error => {
  console.error(error);
  process.exit(1);
});
