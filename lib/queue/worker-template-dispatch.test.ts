import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/whatsapp/channel-service", () => ({
  getWorkerChannelCredential: vi.fn(async (_tx: unknown, context: { channelId: string }) => ({
    id: context.channelId,
    businessId: "",
    phoneNumberId: "test-pn",
    encryptedAccessToken: "x",
    encryptionIv: "x",
    encryptionAuthTag: "x",
    encryptionKeyVersion: 1,
    connectionStatus: "CONNECTED",
  })),
  sendWhatsAppTextMessageWithCredential: vi.fn(),
  sendWhatsAppTemplateMessageWithCredential: vi.fn(),
}));

import { enqueueOutboundMessage } from "@/lib/queue/outbound-outbox";
import { claimOutboundBatch, processClaimedOutbound } from "@/lib/queue/worker-service";
import { sendWhatsAppTemplateMessageWithCredential, sendWhatsAppTextMessageWithCredential } from "@/lib/whatsapp/channel-service";
import { recordWhatsAppOptIn, recordWhatsAppOptOut } from "@/lib/whatsapp/template-eligibility";
import { cleanupOrganizations, fixturePrisma } from "@/tests/rls-test-helpers";

const mockedTemplateSend = vi.mocked(sendWhatsAppTemplateMessageWithCredential);
const mockedTextSend = vi.mocked(sendWhatsAppTextMessageWithCredential);

const suffix = randomUUID().slice(0, 8);
const orgA = `org_wtd_a_${suffix}`;
const orgB = `org_wtd_b_${suffix}`;
const bizA = `biz_wtd_a_${suffix}`;
const bizB = `biz_wtd_b_${suffix}`;

describe("outbox template dispatch (fake provider)", () => {
  let channelAId = "";
  let conversationAId = "";
  let templateAId = "";
  let templateBId = "";
  const phoneA = `+1555700${suffix.slice(0, 4)}`;

  beforeAll(async () => {
    const db = fixturePrisma();
    await db.organization.createMany({
      data: [
        { id: orgA, name: `WTD A ${suffix}` },
        { id: orgB, name: `WTD B ${suffix}` },
      ],
    });
    await db.business.createMany({
      data: [
        { id: bizA, organizationId: orgA, name: `WTD A ${suffix}`, category: "Test" },
        { id: bizB, organizationId: orgB, name: `WTD B ${suffix}`, category: "Test" },
      ],
    });

    const chA = await db.whatsAppChannel.create({
      data: { businessId: bizA, phoneNumberId: `pn_wtd_a_${suffix}`, connectionStatus: "CONNECTED" },
    });
    channelAId = chA.id;
    const tplA = await db.whatsAppTemplate.create({
      data: {
        organizationId: orgA,
        businessId: bizA,
        channelId: channelAId,
        wabaId: `waba_a_${suffix}`,
        name: "appt_confirmed",
        language: "en_US",
        category: "UTILITY",
        status: "APPROVED",
        components: [{ type: "BODY", text: "Hi {{1}}, confirmed for {{2}}." }],
      },
    });
    templateAId = tplA.id;

    await recordWhatsAppOptIn(db, { organizationId: orgA, businessId: bizA }, { phone: phoneA, source: "web_form", evidenceNote: "Consent" });

    const chB = await db.whatsAppChannel.create({
      data: { businessId: bizB, phoneNumberId: `pn_wtd_b_${suffix}`, connectionStatus: "CONNECTED" },
    });
    const tplB = await db.whatsAppTemplate.create({
      data: {
        organizationId: orgB,
        businessId: bizB,
        channelId: chB.id,
        wabaId: `waba_b_${suffix}`,
        name: "other_tenant_tpl",
        language: "en_US",
        category: "UTILITY",
        status: "APPROVED",
        components: [{ type: "BODY", text: "Other tenant" }],
      },
    });
    templateBId = tplB.id;

    const conv = await db.conversation.create({
      data: { businessId: bizA, whatsappChannelId: channelAId, customerPhone: phoneA },
    });
    conversationAId = conv.id;
  });

  beforeEach(() => {
    mockedTemplateSend.mockReset();
    mockedTextSend.mockReset();
  });

  afterAll(async () => {
    await cleanupOrganizations([orgA, orgB]);
  });

  async function queueTemplateJob(templateId: string, bodyParams: string[], idempotencyKey: string) {
    const db = fixturePrisma();
    const message = await db.message.create({
      data: {
        businessId: bizA,
        conversationId: conversationAId,
        whatsappChannelId: channelAId,
        direction: "OUTBOUND",
        role: "HUMAN",
        content: `[template:${templateId}]`,
        deliveryStatus: "PENDING",
      },
    });
    const job = await db.outboundMessageJob.create({
      data: {
        organizationId: orgA,
        businessId: bizA,
        channelId: channelAId,
        conversationId: conversationAId,
        messageId: message.id,
        idempotencyKey,
        availableAt: new Date(Date.now() - 1_000),
        payload: {
          kind: "template",
          templateId,
          templateName: "appt_confirmed",
          language: "en_US",
          params: { body: bodyParams },
        },
      },
    });
    return { job, message };
  }

  it("dispatches approved template with validated Meta payload and keeps duplicate idempotencyKey unique", async () => {
    const key = `tpl-idem-${suffix}`;
    const { job, message } = await queueTemplateJob(templateAId, ["Alice", "May 18"], key);

    // Duplicate enqueue with same idempotencyKey fails uniquely
    await expect(
      fixturePrisma().$transaction((tx) =>
        enqueueOutboundMessage(tx, {
          organizationId: orgA,
          businessId: bizA,
          channelId: channelAId,
          conversationId: conversationAId,
          messageId: message.id,
          idempotencyKey: key,
        }),
      ),
    ).rejects.toBeDefined();

    mockedTemplateSend.mockResolvedValue({ ok: true, messageId: `wamid_tpl_${suffix}`, errorCode: null, ambiguous: false });
    const claim = (await claimOutboundBatch(1, job.id)).find((c) => c.id === job.id);
    expect(claim).toBeDefined();

    const result = await processClaimedOutbound(claim!);
    expect(result).toMatchObject({ status: "sent" });
    expect(mockedTemplateSend).toHaveBeenCalledWith(
      expect.objectContaining({
        templateName: "appt_confirmed",
        languageCode: "en_US",
        components: [{ type: "body", parameters: [{ type: "text", text: "Alice" }, { type: "text", text: "May 18" }] }],
      }),
    );
    expect(mockedTextSend).not.toHaveBeenCalled();
  });

  it("blocks send when template status flips to PAUSED or customer opts out before dispatch, and enforces tenant isolation", async () => {
    // 1. Cross-tenant template rejected
    const cross = await queueTemplateJob(templateBId, [], `tpl-cross-${suffix}`);
    const crossClaim = (await claimOutboundBatch(1, cross.job.id)).find((c) => c.id === cross.job.id);
    expect(await processClaimedOutbound(crossClaim!)).toMatchObject({ status: "failed" });
    expect((await fixturePrisma().outboundMessageJob.findUniqueOrThrow({ where: { id: cross.job.id } })).lastErrorCode).toBe("template_not_found");

    // 2. Status flip to PAUSED before dispatch
    const pausedJob = await queueTemplateJob(templateAId, ["Bob", "May 19"], `tpl-paused-${suffix}`);
    await fixturePrisma().whatsAppTemplate.update({ where: { id: templateAId }, data: { status: "PAUSED" } });
    const pausedClaim = (await claimOutboundBatch(1, pausedJob.job.id)).find((c) => c.id === pausedJob.job.id);
    expect(await processClaimedOutbound(pausedClaim!)).toMatchObject({ status: "failed" });
    expect((await fixturePrisma().outboundMessageJob.findUniqueOrThrow({ where: { id: pausedJob.job.id } })).lastErrorCode).toBe("template_not_approved");

    // Restore APPROVED, then opt-out before dispatch
    await fixturePrisma().whatsAppTemplate.update({ where: { id: templateAId }, data: { status: "APPROVED" } });
    await recordWhatsAppOptOut(fixturePrisma(), { organizationId: orgA, businessId: bizA }, { phone: phoneA, evidenceNote: "STOP" });
    const optOutJob = await queueTemplateJob(templateAId, ["Carol", "May 20"], `tpl-optout-${suffix}`);
    const optOutClaim = (await claimOutboundBatch(1, optOutJob.job.id)).find((c) => c.id === optOutJob.job.id);
    expect(await processClaimedOutbound(optOutClaim!)).toMatchObject({ status: "failed" });
    expect((await fixturePrisma().outboundMessageJob.findUniqueOrThrow({ where: { id: optOutJob.job.id } })).lastErrorCode).toBe("opted_out");

    expect(mockedTemplateSend).not.toHaveBeenCalled();
    expect(mockedTextSend).not.toHaveBeenCalled();
  });
});
