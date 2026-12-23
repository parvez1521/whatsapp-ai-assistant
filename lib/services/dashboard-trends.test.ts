import { describe, expect, it } from "vitest";

import { aiResolvedPercent, bucketDailySeries } from "@/lib/services/dashboard-trends";

const now = new Date("2026-12-23T12:00:00Z");

describe("bucketDailySeries", () => {
  it("buckets into a fixed 7-day series ending today", () => {
    const points = bucketDailySeries({
      conversations: [new Date("2026-12-23T01:00:00Z"), new Date("2026-12-23T05:00:00Z"), new Date("2026-12-17T05:00:00Z")],
      leads: [new Date("2026-12-22T05:00:00Z")],
      bookings: [],
    }, 7, now);
    expect(points).toHaveLength(7);
    expect(points[0].date).toBe("2026-12-17");
    expect(points[6]).toEqual({ date: "2026-12-23", conversations: 2, leads: 0, bookings: 0 });
    expect(points[5].leads).toBe(1);
    expect(points[0].conversations).toBe(1);
  });

  it("ignores dates outside the window", () => {
    const points = bucketDailySeries({ conversations: [new Date("2026-11-01T00:00:00Z")], leads: [], bookings: [] }, 30, now);
    expect(points).toHaveLength(30);
    expect(points.reduce((sum, p) => sum + p.conversations, 0)).toBe(0);
  });
});

describe("aiResolvedPercent", () => {
  it("computes resolved share and handles no data", () => {
    expect(aiResolvedPercent({ aiReplied: 10, handedOver: 2 })).toBe(80);
    expect(aiResolvedPercent({ aiReplied: 10, handedOver: 10 })).toBe(0);
    expect(aiResolvedPercent({ aiReplied: 0, handedOver: 0 })).toBeNull();
    expect(aiResolvedPercent({ aiReplied: 5, handedOver: 9 })).toBe(0);
  });
});
