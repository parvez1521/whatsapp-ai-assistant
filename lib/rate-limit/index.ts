import { PostgresRateLimiter } from "@/lib/rate-limit/postgres";
import type { RateLimiter, RateLimitInput, RateLimitResult } from "@/lib/rate-limit/types";

const globalRateLimiter = globalThis as typeof globalThis & {
  __rateLimiter?: RateLimiter;
};

const activeRateLimiter = globalRateLimiter.__rateLimiter ?? new PostgresRateLimiter();
globalRateLimiter.__rateLimiter = activeRateLimiter;

export function checkRateLimit(input: RateLimitInput): Promise<RateLimitResult> {
  return activeRateLimiter.check(input);
}
