import type { RateLimiter, RateLimitInput, RateLimitResult } from "@/lib/rate-limit/types";

type Entry = { count: number; resetAt: number };

/** Local-development adapter only. State is process-local and is not shared across instances. */
export class MemoryRateLimiter implements RateLimiter {
  private readonly store = new Map<string, Entry>();

  async check({ key, max, windowMs }: RateLimitInput): Promise<RateLimitResult> {
    const now = Date.now();
    const current = this.store.get(key);

    if (!current || current.resetAt <= now) {
      if (this.store.size >= 50_000) {
        for (const [storedKey, entry] of this.store) {
          if (entry.resetAt <= now) this.store.delete(storedKey);
        }
      }

      if (this.store.size >= 50_000) {
        return { success: false, remaining: 0, resetAt: now + windowMs };
      }

      this.store.set(key, { count: 1, resetAt: now + windowMs });
      return { success: true, remaining: max - 1, resetAt: now + windowMs };
    }

    if (current.count >= max) {
      return { success: false, remaining: 0, resetAt: current.resetAt };
    }

    current.count += 1;
    return { success: true, remaining: max - current.count, resetAt: current.resetAt };
  }
}
