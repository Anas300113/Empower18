import { TRPCError } from "@trpc/server";
import { createRequestRateLimiter, requestClientKey } from "./security";
import type { TrpcContext } from "./context";

const limiter = createRequestRateLimiter({ windowMs: 60_000, maxRequests: 30 });

class GuestSearchLimit extends TRPCError {
  constructor(readonly retryAfter: number) {
    super({
      code: "TOO_MANY_REQUESTS",
      message: "Too many searches. Please try again shortly.",
    });
  }
}

export function checkGuestSearch(ctx: TrpcContext) {
  if (ctx.user) return;
  const result = limiter.check(requestClientKey(ctx.req));
  if (!result.allowed) throw new GuestSearchLimit(result.retryAfter);
}

// tRPC otherwise uses 207 for a batch containing successful and limited calls.
export function guestSearchResponseMeta({ errors }: { errors: TRPCError[] }) {
  const limit = errors.find(error => error instanceof GuestSearchLimit);
  return limit
    ? { status: 429, headers: { "Retry-After": String(limit.retryAfter) } }
    : {};
}
