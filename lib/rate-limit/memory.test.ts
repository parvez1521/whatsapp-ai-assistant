import { describe, expect, it } from "vitest";

import { MemoryRateLimiter } from "@/lib/rate-limit/memory";

describe("MemoryRateLimiter", () => {
  it("applies a fixed window and reports remaining attempts", async () => {
    const limiter = new MemoryRateLimiter();
    const input = { key: "user:1", max: 2, windowMs: 60_000 };

    await expect(limiter.check(input)).resolves.toMatchObject({ success: true, remaining: 1 });
    await expect(limiter.check(input)).resolves.toMatchObject({ success: true, remaining: 0 });
    await expect(limiter.check(input)).resolves.toMatchObject({ success: false, remaining: 0 });
  });

  it("keeps tenant or identity keys isolated", async () => {
    const limiter = new MemoryRateLimiter();
    await limiter.check({ key: "org:a", max: 1, windowMs: 60_000 });
    await expect(limiter.check({ key: "org:b", max: 1, windowMs: 60_000 })).resolves.toMatchObject({
      success: true,
    });
  });
});
