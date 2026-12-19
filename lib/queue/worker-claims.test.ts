import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { encryptQueuePayload } from "@/lib/queue/payload-crypto";
import { claimWebhookEvents } from "@/lib/queue/worker-service";
import { JOB_LEASE_MS } from "@/lib/queue/retry-policy";
import { fixturePrisma } from "@/tests/rls-test-helpers";

const fingerprints: string[] = [];

async function databaseTime(offsetMs = 0) {
  const [row] = await fixturePrisma().$queryRaw<Array<{ timestamp: Date }>>`
    SELECT clock_timestamp() + (${offsetMs} * INTERVAL '1 millisecond') AS timestamp
  `;
  return row.timestamp;
}

async function createEvent(status: "PENDING" | "PROCESSING" | "PROCESSED" = "PENDING", lockedAt: Date | null = null, attempts = 0) {
  const fingerprint = randomUUID().replaceAll("-", "");
  fingerprints.push(fingerprint);
  return fixturePrisma().webhookEvent.create({ data: {
    fingerprint,
    eventObject: "whatsapp_business_account",
    status,
    attempts,
    lockedAt,
    ...encryptQueuePayload({ messages: [], statusUpdates: [], eventObject: "whatsapp_business_account" }),
  } });
}

describe("durable webhook worker claims", () => {
  afterAll(async () => {
    if (fingerprints.length) await fixturePrisma().webhookEvent.deleteMany({ where: { fingerprint: { in: fingerprints } } });
  });

  it("does not claim the same event twice across concurrent workers", async () => {
    const event = await createEvent();
    const [first, second] = await Promise.all([claimWebhookEvents(50), claimWebhookEvents(50)]);
    const claims = [...first, ...second].filter((claim) => claim.id === event.id);
    expect(claims).toHaveLength(1);
    expect(claims[0]).toMatchObject({ attempts: 1 });
  });

  it("does not reclaim an active lease", async () => {
    const lockedAt = await databaseTime();
    const event = await createEvent("PROCESSING", lockedAt, 1);
    const claimed = await claimWebhookEvents(50);
    expect(claimed.some((claim) => claim.id === event.id)).toBe(false);
    expect(await fixturePrisma().webhookEvent.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({ status: "PROCESSING", attempts: 1, lockedAt });
  });

  it("reclaims an expired lease while retaining its attempt count", async () => {
    const lockedAt = await databaseTime(-JOB_LEASE_MS - 30_000);
    const event = await createEvent("PROCESSING", lockedAt, 1);
    const claimed = await claimWebhookEvents(50);
    expect(claimed.find((claim) => claim.id === event.id)).toMatchObject({ attempts: 2 });
    const persisted = await fixturePrisma().webhookEvent.findUniqueOrThrow({ where: { id: event.id } });
    expect(persisted).toMatchObject({ status: "PROCESSING", attempts: 2, lastErrorCode: null });
    expect(persisted.lockedAt!.getTime()).toBeGreaterThan(lockedAt.getTime());
  });

  it("never reclaims a completed event", async () => {
    const event = await createEvent("PROCESSED", null, 1);
    const claimed = await claimWebhookEvents(50);
    expect(claimed.some((claim) => claim.id === event.id)).toBe(false);
    expect(await fixturePrisma().webhookEvent.findUniqueOrThrow({ where: { id: event.id } })).toMatchObject({ status: "PROCESSED", attempts: 1 });
  });
});
