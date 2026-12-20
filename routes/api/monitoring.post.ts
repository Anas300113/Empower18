import { defineHandler, getRequestIP } from "h3";
import { categoryHeader } from "../../shared/monitoring";
import { monitor } from "../../server/_core/monitoring";

export default defineHandler(async event => {
  const headers = event.req.headers;
  const status = monitor
    ? await monitor.browser(
        headers.get("sec-fetch-site") ?? undefined,
        headers.get(categoryHeader) ?? undefined,
        (process.env.VERCEL === "1" && headers.get("x-vercel-forwarded-for")) ||
          getRequestIP(event) ||
          "unknown"
      )
    : 404;
  return new Response(null, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
});
