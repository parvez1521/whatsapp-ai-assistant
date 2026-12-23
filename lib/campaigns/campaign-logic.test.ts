import { describe, expect, it } from "vitest";

import {
  campaignIdempotencyKey,
  filterOptedInAudience,
  resolveParamMapping,
  shouldAutoPause,
  staggeredSendAt,
  summarizeCampaign,
} from "@/lib/campaigns/campaign-logic";

describe("resolveParamMapping", () => {
  it("maps name/phone/business and fixed text", () => {
    expect(resolveParamMapping(["{name}", "20% off at {business}", "{phone}"], { name: "Rahul", phone: "919876543210" }, "Test Salon"))
      .toEqual(["Rahul", "20% off at Test Salon", "919876543210"]);
  });
  it("falls back to Customer for missing name", () => {
    expect(resolveParamMapping(["{name}"], { name: null, phone: "91" }, "Salon")).toEqual(["Customer"]);
  });
});

describe("filterOptedInAudience", () => {
  const contacts = [
    { id: "1", name: "A", phone: "911" },
    { id: "2", name: "B", phone: "912" },
    { id: "3", name: "C", phone: "913" },
    { id: "4", name: "A2", phone: "911" },
  ];
  it("keeps only opted-in, skips no-record/opted-out/duplicate", () => {
    const { eligible, skipped } = filterOptedInAudience(contacts, new Map([
      ["911", { optedOut: false }],
      ["912", { optedOut: true }],
    ]));
    expect(eligible.map((c) => c.id)).toEqual(["1"]);
    expect(skipped.map((s) => s.reason)).toEqual(["opted_out", "no_opt_in", "duplicate_phone"]);
  });
});

describe("summarizeCampaign", () => {
  it("counts read as delivered+sent and uses message status", () => {
    const counts = summarizeCampaign([
      { status: "QUEUED", messageStatus: "READ" },
      { status: "QUEUED", messageStatus: "DELIVERED" },
      { status: "QUEUED", messageStatus: "SENT" },
      { status: "QUEUED", messageStatus: "FAILED" },
      { status: "SKIPPED" },
      { status: "QUEUED", messageStatus: "PENDING" },
    ], 2);
    expect(counts).toEqual({ total: 6, queued: 1, sent: 3, delivered: 2, read: 1, failed: 1, skipped: 1, cancelled: 0, replies: 2 });
  });
});

describe("shouldAutoPause", () => {
  it("pauses only after enough attempts with high failure rate", () => {
    expect(shouldAutoPause({ sent: 10, failed: 10 })).toBe(true);
    expect(shouldAutoPause({ sent: 90, failed: 10 })).toBe(false);
    expect(shouldAutoPause({ sent: 0, failed: 5 })).toBe(false);
  });
});

describe("stagger + idempotency", () => {
  it("staggers at 20/minute and keys are per campaign+phone", () => {
    const start = new Date("2026-12-23T10:00:00Z");
    expect(staggeredSendAt(start, 20).getTime() - start.getTime()).toBe(60_000);
    expect(campaignIdempotencyKey("c1", "911")).toBe("broadcast:c1:911");
    expect(campaignIdempotencyKey("c1", "911")).not.toBe(campaignIdempotencyKey("c2", "911"));
  });
});
