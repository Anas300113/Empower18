import { defineHandler } from "h3";
import html from "virtual:page-html";
import { pageResponse } from "../server/_core/pageResponse";
import { publicRedirect } from "../shared/pages";

export default defineHandler(async event => {
  const { pathname, search } = new URL(event.req.url);
  if (
    !["GET", "HEAD"].includes(event.req.method) ||
    /^\/(api|assets|_vercel|__manus__)(\/|$)/.test(pathname)
  ) {
    return new Response(null, { status: 404 });
  }
  const target = publicRedirect(pathname, search);
  if (target) return new Response(null, { status: 308, headers: { Location: target } });
  const { file, status } = await pageResponse(pathname);
  return new Response(event.req.method === "HEAD" ? null : html[file], {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "no-store",
    },
  });
});
