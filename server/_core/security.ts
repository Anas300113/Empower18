import type { Request } from "express";

export function supabaseConnectSources(supabaseUrl: string | undefined): string[] {
  if (!supabaseUrl) return [];
  try {
    const origin = new URL(supabaseUrl).origin;
    const websocket = origin.replace(/^http/, "ws");
    return [origin, websocket];
  } catch {
    return [];
  }
}

export type RateLimitState = { startedAt: number; count: number };

export function createRequestRateLimiter({
  windowMs,
  maxRequests,
  now = () => Date.now(),
  cleanupEvery = 100,
}: {
  windowMs: number;
  maxRequests: number;
  now?: () => number;
  cleanupEvery?: number;
}) {
  const windows = new Map<string, RateLimitState>();
  let requestsSinceCleanup = 0;

  function cleanup(currentTime: number) {
    for (const [key, state] of windows) {
      if (currentTime - state.startedAt >= windowMs) windows.delete(key);
    }
  }

  return {
    check(key: string): { allowed: boolean; remaining: number; retryAfter: number } {
      const currentTime = now();
      if (++requestsSinceCleanup >= cleanupEvery) {
        cleanup(currentTime);
        requestsSinceCleanup = 0;
      }
      const current = windows.get(key);
      if (!current || currentTime - current.startedAt >= windowMs) {
        windows.set(key, { startedAt: currentTime, count: 1 });
        return { allowed: true, retryAfter: 0, remaining: Math.max(0, maxRequests - 1) };
      }
      current.count += 1;
      return {
        allowed: current.count <= maxRequests,
        retryAfter: current.count > maxRequests
          ? Math.ceil((current.startedAt + windowMs - currentTime) / 1000)
          : 0,
        remaining: Math.max(0, maxRequests - current.count),
      };
    },
    size(): number {
      return windows.size;
    },
  };
}

export function requestClientKey(req: Pick<Request, "ip" | "socket">): string {
  return req.ip || req.socket?.remoteAddress || "unknown";
}
