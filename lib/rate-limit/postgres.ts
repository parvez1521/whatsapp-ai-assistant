import { createHmac } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { env } from "@/lib/env";
import { prisma } from "@/lib/db";
import type { RateLimiter, RateLimitInput, RateLimitResult } from "@/lib/rate-limit/types";

type Counter = { count: number; resetAt: Date };

export function rateLimitKeyDigest(value: string) {
  return createHmac("sha256", env.NEXTAUTH_SECRET).update(value).digest("hex");
}

export class PostgresRateLimiter implements RateLimiter {
  async check({ key, max, windowMs }: RateLimitInput): Promise<RateLimitResult> {
    const now = new Date();
    const resetAt = new Date(now.getTime() + Math.max(1000, windowMs));
    const digest = rateLimitKeyDigest(key);
    try {
      const [counter] = await prisma.$queryRaw<Counter[]>(Prisma.sql`
        INSERT INTO "RateLimitCounter" ("key", "count", "resetAt", "updatedAt")
        VALUES (${digest}, 1, ${resetAt}, ${now})
        ON CONFLICT ("key") DO UPDATE SET
          "count" = CASE WHEN "RateLimitCounter"."resetAt" <= ${now} THEN 1 ELSE "RateLimitCounter"."count" + 1 END,
          "resetAt" = CASE WHEN "RateLimitCounter"."resetAt" <= ${now} THEN ${resetAt} ELSE "RateLimitCounter"."resetAt" END,
          "updatedAt" = ${now}
        RETURNING "count", "resetAt"
      `);
      return {
        success: counter.count <= max,
        remaining: Math.max(0, max - counter.count),
        resetAt: counter.resetAt.getTime(),
      };
    } catch {
      // Fail closed if the shared limiter cannot make an atomic decision.
      return { success: false, remaining: 0, resetAt: resetAt.getTime() };
    }
  }
}
