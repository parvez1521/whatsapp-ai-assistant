import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/whatsapp/channel-service", () => ({ getWorkerChannelCredential: vi.fn(async (tx: unknown, context: { channelId: string }) => ({ id: context.channelId, businessId: "", phoneNumberId: "test", encryptedAccessToken: "x", encryptionIv: "x", encryptionAuthTag: "x", encryptionKeyVersion: 1, connectionStatus: "CONNECTED" })), sendWhatsAppTextMessageWithCredential: vi.fn() }));

import { randomUUID } from "node:crypto";
import { fixturePrisma } from "@/tests/rls-test-helpers";
import { claimOutboundBatch, processClaimedOutbound } from "@/lib/queue/worker-service";
import { sendWhatsAppTextMessageWithCredential } from "@/lib/whatsapp/channel-service";

const mockedSend = vi.mocked(sendWhatsAppTextMessageWithCredential);
const suffix = randomUUID();
const ids = { org: `phase5-worker-org-${suffix}`, business: `phase5-worker-business-${suffix}`, channel: `phase5-worker-channel-${suffix}` };

async function createJob(role: "HUMAN" | "ASSISTANT" = "HUMAN") {
  const db = fixturePrisma();
  const conversation = await db.conversation.create({ data: { businessId: ids.business, whatsappChannelId: ids.channel, customerPhone: `1555${randomUUID().replaceAll("-", "").slice(0, 8)}` } });
  const message = await db.message.create({ data: { businessId: ids.business, conversationId: conversation.id, whatsappChannelId: ids.channel, direction: "OUTBOUND", role, content: "Test message", deliveryStatus: "PENDING", ...(role === "ASSISTANT" ? { metadata: { sourceInboundMessageId: "inbound-test-id" } } : {}) } });
  const job = await db.outboundMessageJob.create({ data: { organizationId: ids.org, businessId: ids.business, channelId: ids.channel, conversationId: conversation.id, messageId: message.id, idempotencyKey: `worker-test:${message.id}`, availableAt: new Date(Date.now() - 1_000) } });
  return { job, message, conversation };
}

async function processJob(jobId: string) {
  const claim = (await claimOutboundBatch(1, jobId)).find((item) => item.id === jobId);
  if (!claim) throw new Error("Expected test job to be claimed.");
  return processClaimedOutbound(claim);
}

describe("outbound worker state transitions", () => {
  beforeAll(async () => {
    const db = fixturePrisma();
    await db.organization.create({ data: { id: ids.org, name: "Phase 5 worker test" } });
    await db.business.create({ data: { id: ids.business, organizationId: ids.org, name: "Phase 5 test business", category: "Test" } });
    await db.whatsAppChannel.create({ data: { id: ids.channel, businessId: ids.business, phoneNumberId: `phase5_${Date.now()}`, connectionStatus: "CONNECTED" } });
  });

  beforeEach(() => mockedSend.mockReset());

  afterAll(async () => {
    await fixturePrisma().organization.deleteMany({ where: { id: ids.org } });
  });

  it("sends via the job's tenant channel and persists provider acceptance", async () => {
    const { job, message } = await createJob();
    mockedSend.mockResolvedValue({ ok: true, messageId: `wamid_${suffix}`, errorCode: null, ambiguous: false });
    await expect(processJob(job.id)).resolves.toMatchObject({ status: "sent" });
    expect(mockedSend).toHaveBeenCalledWith(expect.objectContaining({ channel: expect.objectContaining({ id: ids.channel }), text: "Test message" }));
    expect(await fixturePrisma().message.findUniqueOrThrow({ where: { id: message.id } })).toMatchObject({ deliveryStatus: "SENT", channelMessageId: `wamid_${suffix}` });
    expect(await fixturePrisma().outboundMessageJob.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject({ status: "SENT" });
  });

  it("marks ambiguous network results for reconciliation without retrying", async () => {
    const { job, message } = await createJob();
    mockedSend.mockResolvedValue({ ok: false, messageId: null, errorCode: "meta_timeout", ambiguous: true, retryable: false });
    await expect(processJob(job.id)).resolves.toMatchObject({ status: "ambiguous" });
    expect(await fixturePrisma().outboundMessageJob.findUniqueOrThrow({ where: { id: job.id } })).toMatchObject({ status: "AMBIGUOUS", attempts: 1 });
    expect(await fixturePrisma().message.findUniqueOrThrow({ where: { id: message.id } })).toMatchObject({ deliveryStatus: "AMBIGUOUS" });
  });

  it("retries a rate-limited send with a scheduled delay, but not invalid credentials", async () => {
    const first = await createJob();
    mockedSend.mockResolvedValueOnce({ ok: false, messageId: null, errorCode: "meta_http_429", ambiguous: false, retryable: true });
    await processJob(first.job.id);
    expect(await fixturePrisma().outboundMessageJob.findUniqueOrThrow({ where: { id: first.job.id } })).toMatchObject({ status: "QUEUED", attempts: 1, lastErrorCode: "meta_http_429" });
    const second = await createJob();
    mockedSend.mockResolvedValueOnce({ ok: false, messageId: null, errorCode: "credentials_unavailable", ambiguous: false, retryable: false });
    await processJob(second.job.id);
    expect(await fixturePrisma().outboundMessageJob.findUniqueOrThrow({ where: { id: second.job.id } })).toMatchObject({ status: "FAILED", attempts: 1 });
  });
});
