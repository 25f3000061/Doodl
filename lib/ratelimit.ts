import "server-only";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { hasUpstash } from "./store";

export type LimitKind = "generate" | "edit" | "share";

/** Per-IP limits per rolling hour. */
export const RATE_LIMITS: Record<LimitKind, number> = { generate: 10, edit: 30, share: 20 };
const WINDOW_MS = 60 * 60 * 1000;

export interface LimitResult {
  ok: boolean;
  limit: number;
  remaining: number;
  /** Seconds until the next request will be allowed (0 when ok). */
  retryAfterSec: number;
}

interface Limiter {
  check(kind: LimitKind, ip: string): Promise<LimitResult>;
}

class UpstashLimiter implements Limiter {
  private limiters: Record<LimitKind, Ratelimit>;
  constructor(redis: Redis) {
    const make = (kind: LimitKind) =>
      new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(RATE_LIMITS[kind], "1 h"), prefix: `rl:${kind}` });
    this.limiters = { generate: make("generate"), edit: make("edit"), share: make("share") };
  }
  async check(kind: LimitKind, ip: string): Promise<LimitResult> {
    const r = await this.limiters[kind].limit(ip);
    return {
      ok: r.success,
      limit: r.limit,
      remaining: r.remaining,
      retryAfterSec: r.success ? 0 : Math.max(1, Math.ceil((r.reset - Date.now()) / 1000)),
    };
  }
}

/** Sliding-window log kept in process memory (local dev / no Upstash). */
export class MemoryLimiter implements Limiter {
  private hits = new Map<string, number[]>();
  constructor(private now: () => number = Date.now) {}
  async check(kind: LimitKind, ip: string): Promise<LimitResult> {
    const key = `${kind}:${ip}`;
    const now = this.now();
    const limit = RATE_LIMITS[kind];
    const recent = (this.hits.get(key) ?? []).filter((t) => t > now - WINDOW_MS);
    if (recent.length >= limit) {
      this.hits.set(key, recent);
      const oldest = recent[0] ?? now;
      return { ok: false, limit, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000)) };
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) this.prune(now);
    return { ok: true, limit, remaining: limit - recent.length, retryAfterSec: 0 };
  }
  private prune(now: number) {
    for (const [k, v] of this.hits) if (!v.some((t) => t > now - WINDOW_MS)) this.hits.delete(k);
  }
}

const globalForLimiter = globalThis as unknown as { __doodleLimiter?: Limiter };

function getLimiter(): Limiter {
  globalForLimiter.__doodleLimiter ??= hasUpstash() ? new UpstashLimiter(Redis.fromEnv()) : new MemoryLimiter();
  return globalForLimiter.__doodleLimiter;
}

const NOUN: Record<LimitKind, string> = { generate: "games", edit: "changes", share: "shares" };

/** Friendly 429 text, e.g. "You've made 10 games this hour. Try again in 12 minutes." */
export function rateLimitMessage(kind: LimitKind, retryAfterSec: number): string {
  const minutes = Math.ceil(retryAfterSec / 60);
  const wait = minutes <= 1 ? "a minute" : `${minutes} minutes`;
  return `You've made ${RATE_LIMITS[kind]} ${NOUN[kind]} this hour, which is our limit. Take a breather and try again in ${wait}.`;
}

/** Checks the limit; returns a ready 429 Response when exceeded, otherwise null. */
export async function enforceRateLimit(kind: LimitKind, ip: string): Promise<Response | null> {
  let result: LimitResult;
  try {
    result = await getLimiter().check(kind, ip);
  } catch (err) {
    // Fail open: a limiter outage should not take the app down.
    console.error("[ratelimit] check failed, allowing request", err);
    return null;
  }
  if (result.ok) return null;
  console.warn(`[ratelimit] ${kind} limit hit for ${ip}`);
  return Response.json(
    { error: { code: "rate_limited", message: rateLimitMessage(kind, result.retryAfterSec) } },
    {
      status: 429,
      headers: {
        "Retry-After": String(result.retryAfterSec),
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": "0",
      },
    },
  );
}
