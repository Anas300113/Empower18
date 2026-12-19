import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createRequestRateLimiter } from "./security";

const limit = createRequestRateLimiter({ windowMs: 60_000, maxRequests: 5 });

function config() {
  const siteKey = process.env.TURNSTILE_SITE_KEY?.trim();
  const secret = process.env.TURNSTILE_SECRET_KEY?.trim();
  const hostname = process.env.TURNSTILE_HOSTNAME?.trim().toLowerCase();
  if (!siteKey || !secret || !hostname) return null;
  return { siteKey, secret, hostname };
}

export function intakeSiteKey() {
  return config()?.siteKey ?? null;
}

const result = z.object({
  success: z.literal(true),
  action: z.literal("listing_intake"),
  hostname: z.string(),
});

export async function verifySubmission(token: string, clientKey: string) {
  const settings = config();
  if (!settings)
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Submissions are currently closed.",
    });
  if (!limit.check(clientKey).allowed)
    throw new TRPCError({
      code: "TOO_MANY_REQUESTS",
      message: "Too many submissions. Wait a minute and retry.",
    });
  let data: unknown;
  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(5000),
        body: new URLSearchParams({ secret: settings.secret, response: token }),
      }
    );
    if (!response.ok) throw new Error("Challenge unavailable");
    data = await response.json();
  } catch {
    throw new TRPCError({
      code: "SERVICE_UNAVAILABLE",
      message: "Could not verify the security check. Please retry.",
    });
  }
  const verified = result.safeParse(data);
  if (!verified.success || verified.data.hostname !== settings.hostname)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Please complete a new security check.",
    });
}
