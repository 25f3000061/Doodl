import { describe, expect, it } from "vitest";
import { MemoryLimiter, RATE_LIMITS, rateLimitMessage } from "@/lib/ratelimit";

describe("MemoryLimiter", () => {
  it("allows 10 generations per hour per IP, then blocks", async () => {
    let now = 1_000_000;
    const limiter = new MemoryLimiter(() => now);
    for (let i = 0; i < RATE_LIMITS.generate; i++) {
      expect((await limiter.check("generate", "1.1.1.1")).ok).toBe(true);
    }
    const blocked = await limiter.check("generate", "1.1.1.1");
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBe(3600);
    // other IPs and other kinds are independent
    expect((await limiter.check("generate", "2.2.2.2")).ok).toBe(true);
    expect((await limiter.check("edit", "1.1.1.1")).ok).toBe(true);
    // the window slides
    now += 60 * 60 * 1000 + 1;
    expect((await limiter.check("generate", "1.1.1.1")).ok).toBe(true);
  });

  it("allows 30 edits per hour", async () => {
    const limiter = new MemoryLimiter(() => 0);
    for (let i = 0; i < 30; i++) expect((await limiter.check("edit", "x")).ok).toBe(true);
    expect((await limiter.check("edit", "x")).ok).toBe(false);
  });

  it("writes a friendly message", () => {
    expect(rateLimitMessage("generate", 700)).toBe(
      "You've made 10 games this hour, which is our limit. Take a breather and try again in 12 minutes.",
    );
  });
});
