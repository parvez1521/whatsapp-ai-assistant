export type RateLimitInput = {
  key: string;
  max: number;
  windowMs: number;
};

export type RateLimitResult = {
  success: boolean;
  remaining: number;
  resetAt: number;
};

/** Async contract so a shared Redis/Postgres implementation can replace local memory. */
export interface RateLimiter {
  check(input: RateLimitInput): Promise<RateLimitResult>;
}
