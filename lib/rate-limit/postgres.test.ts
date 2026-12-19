import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { PostgresRateLimiter, rateLimitKeyDigest } from "@/lib/rate-limit/postgres";

const limiter = new PostgresRateLimiter();
const keys: string[] = [];

describe("PostgreSQL shared rate limiter", () => {
  afterAll(async () => { if (keys.length) await prisma.rateLimitCounter.deleteMany({ where: { key: { in: keys } } }); });

  it("enforces one shared atomic window under concurrent requests", async () => {
    const rawKey = `concurrency-test:${randomUUID()}`;
    const digest = rateLimitKeyDigest(rawKey);
    keys.push(digest);
    const results = await Promise.all(Array.from({ length: 24 }, () => limiter.check({ key: rawKey, max: 7, windowMs: 60_000 })));
    expect(results.filter((result) => result.success)).toHaveLength(7);
    expect(results.filter((result) => !result.success)).toHaveLength(17);
    expect(await prisma.rateLimitCounter.findUniqueOrThrow({ where: { key: digest } })).toMatchObject({ count: 24 });
  });
});
