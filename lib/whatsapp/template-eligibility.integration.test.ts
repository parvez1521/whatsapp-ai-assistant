import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  checkFreeFormSendEligibility,
  checkTemplateSendEligibility,
  recordWhatsAppOptIn,
  recordWhatsAppOptOut,
} from "@/lib/whatsapp/template-eligibility";
import {
  cleanupOrganizations,
  seedWorkspace,
  tenantTransaction,
  workerTransaction,
  type RlsFixtureContext,
} from "@/tests/rls-test-helpers";

const suffix = randomUUID().slice(0, 8);
const orgA = `org_elig_a_${suffix}`;
const orgB = `org_elig_b_${suffix}`;
const bizA = `biz_elig_a_${suffix}`;
const bizB = `biz_elig_b_${suffix}`;
const userA = `user_elig_a_${suffix}`;
const userB = `user_elig_b_${suffix}`;

const ctxA: RlsFixtureContext = { userId: userA, organizationId: orgA, businessId: bizA, role: "OWNER" };
const ctxB: RlsFixtureContext = { userId: userB, organizationId: orgB, businessId: bizB, role: "OWNER" };

describe("WhatsApp opt-in ledger, 24h window & template eligibility", () => {
  let channelAId = "";
  let approvedTplId = "";
  let pausedTplId = "";
  let convRecentId = "";
  let convExpiredId = "";

  beforeAll(async () => {
    await seedWorkspace({ userId: userA, email: `${userA}@example.test`, organizationId: orgA, businessId: bizA, name: `Elig A ${suffix}` });
    await seedWorkspace({ userId: userB, email: `${userB}@example.test`, organizationId: orgB, businessId: bizB, name: `Elig B ${suffix}` });

    await tenantTransaction(ctxA, async (tx) => {
      const ch = await tx.whatsAppChannel.create({
        data: { businessId: bizA, phoneNumberId: `pn_elig_${suffix}`, connectionStatus: "CONNECTED" },
      });
      channelAId = ch.id;

      const approved = await tx.whatsAppTemplate.create({
        data: {
          organizationId: orgA,
          businessId: bizA,
          channelId: channelAId,
          wabaId: `waba_${suffix}`,
          name: "approved_tpl",
          language: "en_US",
          category: "UTILITY",
          status: "APPROVED",
          components: [{ type: "BODY", text: "Hi {{1}}" }],
        },
      });
      approvedTplId = approved.id;

      const paused = await tx.whatsAppTemplate.create({
        data: {
          organizationId: orgA,
          businessId: bizA,
          channelId: channelAId,
          wabaId: `waba_${suffix}`,
          name: "paused_tpl",
          language: "en_US",
          category: "UTILITY",
          status: "PAUSED",
          components: [{ type: "BODY", text: "Hi {{1}}" }],
        },
      });
      pausedTplId = paused.id;
    });

    const recentTime = new Date("2026-12-18T10:00:00Z");
    const expiredTime = new Date("2026-12-16T10:00:00Z");

    await workerTransaction({ ...ctxA, channelId: channelAId }, async (tx) => {
      const c1 = await tx.conversation.create({
        data: { businessId: bizA, whatsappChannelId: channelAId, customerPhone: "+15550003001", lastMessageAt: recentTime },
      });
      convRecentId = c1.id;
      await tx.message.create({
        data: { businessId: bizA, conversationId: c1.id, whatsappChannelId: channelAId, direction: "INBOUND", role: "CUSTOMER", content: "Hi", createdAt: recentTime },
      });

      const c2 = await tx.conversation.create({
        data: { businessId: bizA, whatsappChannelId: channelAId, customerPhone: "+15550003002", lastMessageAt: expiredTime },
      });
      convExpiredId = c2.id;
      await tx.message.create({
        data: { businessId: bizA, conversationId: c2.id, whatsappChannelId: channelAId, direction: "INBOUND", role: "CUSTOMER", content: "Old", createdAt: expiredTime },
      });
    });
  });

  afterAll(async () => {
    await cleanupOrganizations([orgA, orgB], [userA, userB]);
  });

  it("denies template send when template is missing, not APPROVED, has no opt-in, or is opted out", async () => {
    const phone = "+15550003001";

    // 1. Missing template
    const missing = await tenantTransaction(ctxA, (tx) =>
      checkTemplateSendEligibility(tx, ctxA, { templateId: "nonexistent", customerPhone: phone }),
    );
    expect(missing).toMatchObject({ eligible: false, reason: "template_not_found" });

    // 2. Not APPROVED
    const notApproved = await tenantTransaction(ctxA, (tx) =>
      checkTemplateSendEligibility(tx, ctxA, { templateId: pausedTplId, customerPhone: phone }),
    );
    expect(notApproved).toMatchObject({ eligible: false, reason: "template_not_approved" });

    // 3. No opt-in
    const noOptIn = await tenantTransaction(ctxA, (tx) =>
      checkTemplateSendEligibility(tx, ctxA, { templateId: approvedTplId, customerPhone: phone }),
    );
    expect(noOptIn).toMatchObject({ eligible: false, reason: "no_opt_in" });

    // 4. Opted in -> eligible
    await tenantTransaction(ctxA, (tx) =>
      recordWhatsAppOptIn(tx, ctxA, { phone, source: "web_form", evidenceNote: "Checked box" }),
    );
    const allowed = await tenantTransaction(ctxA, (tx) =>
      checkTemplateSendEligibility(tx, ctxA, { templateId: approvedTplId, customerPhone: phone }),
    );
    expect(allowed).toMatchObject({ eligible: true });

    // 5. Opted out -> denied
    await tenantTransaction(ctxA, (tx) =>
      recordWhatsAppOptOut(tx, ctxA, { phone, evidenceNote: "Replied STOP" }),
    );
    const optedOut = await tenantTransaction(ctxA, (tx) =>
      checkTemplateSendEligibility(tx, ctxA, { templateId: approvedTplId, customerPhone: phone }),
    );
    expect(optedOut).toMatchObject({ eligible: false, reason: "opted_out" });
  });

  it("allows free-form text inside 24h window and denies outside 24h window", async () => {
    const now = new Date("2026-12-18T12:00:00Z");

    const inside = await tenantTransaction(ctxA, (tx) =>
      checkFreeFormSendEligibility(tx, ctxA, { conversationId: convRecentId, now }),
    );
    expect(inside).toMatchObject({ eligible: true });

    const outside = await tenantTransaction(ctxA, (tx) =>
      checkFreeFormSendEligibility(tx, ctxA, { conversationId: convExpiredId, now }),
    );
    expect(outside).toMatchObject({ eligible: false, reason: "outside_24h_window" });
  });

  it("enforces RLS tenant isolation on WhatsAppOptIn", async () => {
    const bRows = await tenantTransaction(ctxB, (tx) => tx.whatsAppOptIn.findMany({ where: { businessId: bizA } }));
    expect(bRows).toHaveLength(0);

    await expect(
      tenantTransaction(ctxB, (tx) =>
        tx.whatsAppOptIn.create({
          data: { organizationId: orgA, businessId: bizA, phone: "+15550003099", source: "forged", optedInAt: new Date() },
        }),
      ),
    ).rejects.toBeDefined();
  });
});
