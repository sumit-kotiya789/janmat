import { HttpError } from "@/lib/http-error";

export type RateLimitResult = { ok: boolean; remaining: number; resetAt: number };

/** Swap MemoryRateLimiter for a Redis implementation (INCR + PEXPIRE) to share limits across instances. */
export interface RateLimiter {
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult>;
  reset(key: string): Promise<void>;
}

/** Fixed-window counter held in process memory. */
// ponytail: per-process limits reset on restart and aren't shared between instances; use Redis when scaling out.
export class MemoryRateLimiter implements RateLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>();
  private lastSweep = Date.now();

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const now = Date.now();
    this.sweep(now);
    let entry = this.hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + windowMs };
      this.hits.set(key, entry);
    }
    entry.count += 1;
    return { ok: entry.count <= limit, remaining: Math.max(0, limit - entry.count), resetAt: entry.resetAt };
  }

  async reset(key: string) {
    this.hits.delete(key);
  }

  private sweep(now: number) {
    if (now - this.lastSweep < 60_000) return;
    this.lastSweep = now;
    for (const [k, v] of this.hits) if (v.resetAt <= now) this.hits.delete(k);
  }
}

const g = globalThis as unknown as { __rateLimiter?: RateLimiter };
export const rateLimiter: RateLimiter = (g.__rateLimiter ??= new MemoryRateLimiter());

/** Consumes one hit and throws 429 with a friendly message when the limit is exceeded. */
export async function enforceRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  message = "Too many attempts. Please wait a moment and try again.",
) {
  const result = await rateLimiter.consume(key, limit, windowMs);
  if (!result.ok) {
    const seconds = Math.ceil((result.resetAt - Date.now()) / 1000);
    throw new HttpError(429, `${message} (try again in ${seconds}s)`, { code: "RATE_LIMITED" });
  }
  return result;
}
