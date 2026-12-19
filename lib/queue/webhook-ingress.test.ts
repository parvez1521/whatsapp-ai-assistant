import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { persistWebhookEvent } from "@/lib/queue/webhook-queue";
import { fixturePrisma } from "@/tests/rls-test-helpers";

const suffix = randomUUID();
const orgId = `ingress_org_${suffix}`;
const businessId = `ingress_business_${suffix}`;
const channelId = `ingress_channel_${suffix}`;
const phoneNumberId = `ingress_phone_${suffix}`;
const eventIds: string[] = [];
const fixtures = fixturePrisma();

describe("restricted Meta webhook ingress", () => {
  beforeAll(async () => {
    await fixtures.organization.create({ data: { id: orgId, name: "Ingress test" } });
    await fixtures.business.create({ data: { id: businessId, organizationId: orgId, name: "Ingress business", category: "Test" } });
    await fixtures.whatsAppChannel.create({ data: { id: channelId, businessId, phoneNumberId, connectionStatus: "CONNECTED" } });
  });

  afterAll(async () => {
    if (eventIds.length) await fixtures.webhookEvent.deleteMany({ where: { id: { in: eventIds } } });
    await fixtures.organization.deleteMany({ where: { id: orgId } });
  });

  it("persists only minimal channel mapping and deduplicates through the restricted function", async () => {
    const rawBody = new TextEncoder().encode(`known-${suffix}`);
    const payload = { eventObject: "whatsapp_business_account", statusUpdates: [], messages: [{
      phoneNumberId, customerPhone: "+15550000001", externalMessageId: `wamid_${suffix}`, messageType: "text", text: "Hello",
    }] };
    const first = await persistWebhookEvent({ rawBody, payload });
    expect(first.duplicate).toBe(false);
    expect(first.eventId).toBeTruthy();
    eventIds.push(first.eventId!);
    const row = await fixtures.webhookEvent.findUniqueOrThrow({ where: { id: first.eventId! } });
    expect(row).toMatchObject({ channelId, organizationId: orgId, status: "PENDING" });
    expect(row.payloadCiphertext).toBeTruthy();
    expect(await persistWebhookEvent({ rawBody, payload })).toMatchObject({ duplicate: true, eventId: null });
    expect((await fixtures.webhookEvent.findUniqueOrThrow({ where: { id: first.eventId! } })).duplicateCount).toBe(1);
  });

  it("stores unknown phone IDs without exposing or inventing a tenant", async () => {
    const rawBody = new TextEncoder().encode(`unknown-${suffix}`);
    const result = await persistWebhookEvent({ rawBody, payload: {
      eventObject: "whatsapp_business_account", statusUpdates: [], messages: [{
        phoneNumberId: `unknown_${suffix}`, customerPhone: "+15550000002", externalMessageId: `wamid_unknown_${suffix}`, messageType: "text", text: "Hello",
      }],
    } });
    expect(result.eventId).toBeTruthy();
    eventIds.push(result.eventId!);
    const row = await fixtures.webhookEvent.findUniqueOrThrow({ where: { id: result.eventId! } });
    expect(row).toMatchObject({ channelId: null, organizationId: null, status: "PENDING" });
  });
});
