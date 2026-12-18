import { afterEach, expect, it, vi } from "vitest";
import express from "express";
import { once } from "node:events";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { createApp, toWebHandler } from "nitro/h3";
import handler from "../../routes/api/trpc/[...]";
import { appRouter } from "../routers";
import * as listings from "../db/opportunities";
import * as profiles from "../db/profile";
import { STUDENT_A } from "../_tests/helpers/fixtures";
import { makeContext } from "../_tests/helpers/context";
import { createContext } from "./context";
import { guestSearchResponseMeta } from "./guestSearch";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function stubSearch() {
  return vi
    .spyOn(listings, "listPublishedOpportunities")
    .mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
}

const endpoint = "/api/trpc/";
const path = "opportunities.list";
const thirty = Array(30).fill(path).join(",") + "?batch=1";

it("limits each guest search in Nitro batches and leaves other calls and IPs available", async () => {
  const search = stubSearch();
  vi.stubEnv("VERCEL", "1");
  const clock = vi.spyOn(Date, "now").mockReturnValue(100000);
  const app = createApp();
  app.use("/api/trpc/**", handler);
  const serve = toWebHandler(app);
  const ip = "192.0.2.10";
  const call = (query: string, address = ip) =>
    serve(
      new Request("http://local" + endpoint + query, {
        headers: {
          "x-vercel-forwarded-for": address,
          "x-forwarded-for": "192.0.2.200",
        },
      })
    );
  expect((await call(thirty)).status).toBe(200);
  expect(search).toHaveBeenCalledTimes(30);
  clock.mockReturnValue(115500);
  const response = await call(path + ",auth.me?batch=1");
  expect(response.status).toBe(429);
  expect(response.headers.get("retry-after")).toBe("45");
  const [limited, identity] = await response.json();
  expect(limited.error.json.data.code).toBe("TOO_MANY_REQUESTS");
  expect(identity.result.data.json).toBeNull();
  expect(search).toHaveBeenCalledTimes(30);
  expect((await call(path, "192.0.2.11")).status).toBe(200);
  clock.mockReturnValue(160000);
  expect((await call(path)).status).toBe(200);
});

it("applies the same limit to filtered Express requests without restricting authenticated students", async () => {
  const search = stubSearch();
  const app = express();
  app.set("trust proxy", 1);
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
      responseMeta: guestSearchResponseMeta,
    })
  );
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Expected local port");
    const ip = "192.0.2.21";
    const call = (query: string) =>
      fetch("http://127.0.0.1:" + address.port + endpoint + query, {
        headers: { "x-forwarded-for": ip },
      });
    expect((await call(thirty)).status).toBe(200);
    const input = encodeURIComponent(
      JSON.stringify({ json: { page: 2, search: "design" } })
    );
    const response = await call(path + "?input=" + input);
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(search).toHaveBeenCalledTimes(30);
    vi.spyOn(profiles, "getStudentProfileByUserId").mockResolvedValue(null);
    const context = makeContext(STUDENT_A);
    Object.defineProperty(context.req, "ip", { value: ip });
    await appRouter
      .createCaller(context)
      .opportunities.list({ page: 2, search: "design" });
    expect(search).toHaveBeenCalledTimes(31);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});
