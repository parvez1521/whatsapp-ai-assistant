import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

vi.mock("@/lib/ai/receptionist", () => ({
  generateReceptionistDecision: vi.fn().mockResolvedValue({ replyText: "Mock reply", needsHumanFollowUp: false, confidence: 1, reason: "test" }),
}));

import { cleanupOrganizations, fixturePrisma } from "@/tests/rls-test-helpers";
import { rateLimitKeyDigest } from "@/lib/rate-limit/postgres";
import { generateReceptionistDecision } from "@/lib/ai/receptionist";
import { processWebhookBatch } from "@/lib/queue/worker-service";
import { POST } from "@/app/api/webhook/whatsapp/route";

const suffix = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
const prisma = fixturePrisma();
const syntheticFingerprints = new Set<string>();
const syntheticRateLimitKeys = new Set<string>();
const ids = {
  orgA: `hook_org_a_${suffix}`,
  orgB: `hook_org_b_${suffix}`,
  businessA: `hook_biz_a_${suffix}`,
  businessB: `hook_biz_b_${suffix}`,
  channelA: `hook_channel_a_${suffix}`,
  channelB: `hook_channel_b_${suffix}`,
  phoneA: `71${Date.now()}`,
  phoneB: `72${Date.now()}`,
};

function messagePayload(phoneNumberId: string, messageId: string, from: string) {
  return {
    object: "whatsapp_business_account",
    entry: [{ changes: [{ value: {
      metadata: { phone_number_id: phoneNumberId },
      contacts: [{ wa_id: from, profile: { name: "Test customer" } }],
      messages: [{ id: messageId, from, timestamp: "1797271200", type: "text", text: { body: "Hello" } }],
    } }] }],
  };
}

async function sendWebhook(payload: unknown, ip = `test-${suffix}`) {
  syntheticFingerprints.add(createHash("sha256").update(JSON.stringify(payload)).digest("hex"));
  syntheticRateLimitKeys.add(rateLimitKeyDigest(`webhook:${ip}`));
  return POST(new Request("http://localhost/api/webhook/whatsapp", {
    method: "POST",
    headers: { "content-type": "application/json", "x-hub-signature-256": "test:mock", "x-real-ip": ip },
    body: JSON.stringify(payload),
  }));
}

describe("WhatsApp webhook channel routing", () => {
  beforeAll(async () => {
    await prisma.organization.createMany({ data: [{ id: ids.orgA, name: "Webhook A" }, { id: ids.orgB, name: "Webhook B" }] });
    await prisma.business.createMany({
      data: [
        { id: ids.businessA, organizationId: ids.orgA, name: "Webhook Business A", category: "Retail" },
        { id: ids.businessB, organizationId: ids.orgB, name: "Webhook Business B", category: "Retail" },
      ],
    });
    await prisma.whatsAppChannel.createMany({
      data: [
        { id: ids.channelA, businessId: ids.businessA, phoneNumberId: ids.phoneA, connectionStatus: "CONNECTED" },
        { id: ids.channelB, businessId: ids.businessB, phoneNumberId: ids.phoneB, connectionStatus: "CONNECTED" },
      ],
    });
    await prisma.botSetting.createMany({
      data: [
        { businessId: ids.businessA, escalationMessage: "A", autoReplyEnabled: false },
        { businessId: ids.businessB, escalationMessage: "B", autoReplyEnabled: false },
      ],
    });
  });

  afterAll(async () => {
    if (syntheticFingerprints.size) await prisma.webhookEvent.deleteMany({ where: { fingerprint: { in: [...syntheticFingerprints] } } });
    if (syntheticRateLimitKeys.size) await prisma.rateLimitCounter.deleteMany({ where: { key: { in: [...syntheticRateLimitKeys] } } });
    await cleanupOrganizations([ids.orgA, ids.orgB]);
  });

  it("routes messages by phone number ID and deduplicates identical webhook deliveries", async () => {
    const payloadA = messagePayload(ids.phoneA, `wamid_a_${suffix}`, "15550007001");
    const payloadB = messagePayload(ids.phoneB, `wamid_b_${suffix}`, "15550007002");
    const first = await sendWebhook(payloadA);
    expect(first.status).toBe(200);
    const fingerprintA = createHash("sha256").update(JSON.stringify(payloadA)).digest("hex");
    const queuedEvent = await prisma.webhookEvent.findUniqueOrThrow({ where: { fingerprint: fingerprintA } });
    expect(queuedEvent).toMatchObject({ status: "PENDING", attempts: 0 });
    expect(queuedEvent.payloadCiphertext).toBeTruthy();
    expect(queuedEvent.payloadCiphertext).not.toContain("15550007001");
    const repeated = await sendWebhook(payloadA);
    expect(repeated.status).toBe(200);
    expect(await repeated.json()).toMatchObject({ duplicate: true });
    await processWebhookBatch(10);

    expect((await sendWebhook(payloadB, `test-${suffix}-channel-b`)).status).toBe(200);
    await processWebhookBatch(10);
    const fingerprints = [payloadA, payloadB].map((payload) => createHash("sha256").update(JSON.stringify(payload)).digest("hex"));
    const [conversationA, conversationB, messageCount, eventCount] = await Promise.all([
      prisma.conversation.findFirst({ where: { businessId: ids.businessA, whatsappChannelId: ids.channelA }, include: { messages: true } }),
      prisma.conversation.findFirst({ where: { businessId: ids.businessB, whatsappChannelId: ids.channelB }, include: { messages: true } }),
      prisma.message.count({ where: { channelMessageId: { in: [`wamid_a_${suffix}`, `wamid_b_${suffix}`] } } }),
      prisma.webhookEvent.count({ where: { fingerprint: { in: fingerprints } } }),
    ]);
    expect(conversationA?.businessId).toBe(ids.businessA);
    expect(conversationA?.messages).toHaveLength(1);
    expect(conversationB?.businessId).toBe(ids.businessB);
    expect(conversationB?.messages).toHaveLength(1);
    expect(messageCount).toBe(2);
    expect(eventCount).toBe(2);
  });

  it("safely ignores an unknown phone number ID", async () => {
    const payload = messagePayload(`73${Date.now()}`, `wamid_unknown_${suffix}`, "15550007003");
    const response = await sendWebhook(payload, `test-${suffix}-unknown`);
    expect(response.status).toBe(200);
    await processWebhookBatch(10);
    expect(await prisma.message.count({ where: { channelMessageId: `wamid_unknown_${suffix}` } })).toBe(0);
  });

  it("does not apply a status update received on another tenant's channel", async () => {
    const conversation = await prisma.conversation.create({
      data: { businessId: ids.businessA, whatsappChannelId: ids.channelA, customerPhone: "15550007004" },
    });
    const externalId = `wamid_status_${suffix}`;
    const message = await prisma.message.create({
      data: { businessId: ids.businessA, conversationId: conversation.id, whatsappChannelId: ids.channelA, channelMessageId: externalId, direction: "OUTBOUND", role: "ASSISTANT", content: "Sent", deliveryStatus: "SENT" },
    });
    const payload = {
      object: "whatsapp_business_account",
      entry: [{ changes: [{ value: { metadata: { phone_number_id: ids.phoneB }, statuses: [{ id: externalId, status: "read", timestamp: "1797271201" }] } }] }],
    };
    expect((await sendWebhook(payload, `test-${suffix}-status`)).status).toBe(200);
    await processWebhookBatch(10);
    expect((await prisma.message.findUniqueOrThrow({ where: { id: message.id } })).deliveryStatus).toBe("SENT");
  });

  it("keeps status transitions monotonic when updates arrive out of order", async () => {
    const conversation = await prisma.conversation.create({
      data: { businessId: ids.businessA, whatsappChannelId: ids.channelA, customerPhone: "15550007005" },
    });
    const externalId = `wamid_order_${suffix}`;
    const message = await prisma.message.create({
      data: { businessId: ids.businessA, conversationId: conversation.id, whatsappChannelId: ids.channelA, channelMessageId: externalId, direction: "OUTBOUND", role: "ASSISTANT", content: "Sent", deliveryStatus: "SENT" },
    });
    const payload = {
      object: "whatsapp_business_account",
      entry: [{ changes: [{ value: { metadata: { phone_number_id: ids.phoneA }, statuses: [
        { id: externalId, status: "read", timestamp: "1797271202" },
        { id: externalId, status: "sent", timestamp: "1797271200" },
      ] } }] }],
    };
    expect((await sendWebhook(payload, `test-${suffix}-ordering`)).status).toBe(200);
    await processWebhookBatch(10);
    expect((await prisma.message.findUniqueOrThrow({ where: { id: message.id } })).deliveryStatus).toBe("READ");
  });

  it("keeps AI replies paused after a human takes over a conversation", async () => {
    vi.mocked(generateReceptionistDecision).mockClear();
    await prisma.botSetting.update({ where: { businessId: ids.businessA }, data: { autoReplyEnabled: true } });
    const conversation = await prisma.conversation.create({
      data: { businessId: ids.businessA, whatsappChannelId: ids.channelA, customerPhone: "15550007006", autoReplyPaused: true },
    });
    const payload = messagePayload(ids.phoneA, `wamid_paused_${suffix}`, "15550007006");
    expect((await sendWebhook(payload, `test-${suffix}-paused`)).status).toBe(200);
    await processWebhookBatch(10);
    expect(vi.mocked(generateReceptionistDecision)).not.toHaveBeenCalled();
    expect(await prisma.message.count({ where: { conversationId: conversation.id, direction: "OUTBOUND" } })).toBe(0);
  });
});
