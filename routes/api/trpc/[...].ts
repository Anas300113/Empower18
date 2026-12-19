import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { guestSearchResponseMeta } from "../../../server/_core/guestSearch";
import { defineHandler, getRequestIP } from "h3";
import { createContext } from "../../../server/_core/context";
import { appRouter } from "../../../server/routers";
import { monitor } from "../../../server/_core/monitoring";
import { reportingHeader } from "../../../shared/monitoring";

export default defineHandler(event =>
  fetchRequestHandler({
    endpoint: "/api/trpc",
    req: event.req,
    router: appRouter,
    responseMeta: guestSearchResponseMeta,
    onError: ({ error }) => {
      const report = monitor?.procedure(error.code);
      if (report) event.waitUntil(report);
    },
    createContext: async ({ req, resHeaders }) => {
      resHeaders.set("Cache-Control", "no-store");
      if (monitor) resHeaders.set(reportingHeader, "1");
      const expressRequest = {
        ip: (process.env.VERCEL === "1" && req.headers.get("x-vercel-forwarded-for")) || getRequestIP(event) || "unknown",
        headers: Object.fromEntries(req.headers.entries()),
      } as unknown as CreateExpressContextOptions["req"];
      const expressResponse = {
        clearCookie(
          name: string,
          options?: {
            path?: string;
            httpOnly?: boolean;
            secure?: boolean;
            sameSite?: string | boolean;
          }
        ) {
          const parts = [`${name}=`, `Path=${options?.path ?? "/"}`];
          if (options?.httpOnly) parts.push("HttpOnly");
          if (options?.secure) parts.push("Secure");
          if (options?.sameSite) {
            const value =
              typeof options.sameSite === "string"
                ? options.sameSite[0]!.toUpperCase() + options.sameSite.slice(1)
                : "Strict";
            parts.push(`SameSite=${value}`);
          }
          parts.push("Max-Age=0");
          resHeaders.append("Set-Cookie", parts.join("; "));
        },
      } as unknown as CreateExpressContextOptions["res"];

      return createContext({ req: expressRequest, res: expressResponse });
    },
  })
);
