import { defineHandler } from "h3";
import html from "virtual:page-html";
import { pageResponse } from "../server/_core/pageResponse";

export default defineHandler(async event => {
  const { pathname } = new URL(event.req.url);
  if (
    !["GET", "HEAD"].includes(event.req.method) ||
    /^\/(api|assets|_vercel|__manus__)(\/|$)/.test(pathname)
  ) {
    return new Response(null, { status: 404 });
  }
  const { file, status } = await pageResponse(pathname);
  return new Response(event.req.method === "HEAD" ? null : html[file], {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
});
