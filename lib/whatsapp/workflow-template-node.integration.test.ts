import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { publishWorkflow, WorkflowServiceError } from "@/lib/automation/services/workflow-service";
import { recordWhatsAppOptIn } from "@/lib/whatsapp/template-eligibility";
import { executeSendTemplateNode, WorkflowTemplateNodeError } from "@/lib/whatsapp/workflow-template-node";
import {
  cleanupOrganizations,
  seedWorkspace,
  tenantTransaction,
  workerTransaction,
  type RlsFixtureContext,
} from "@/tests/rls-test-helpers";

const suffix = randomUUID().slice(0, 8);
const orgId = `org_wtn_${suffix}`;
const bizId = `biz_wtn_${suffix}`;
const userId = `user_wtn_${suffix}`;
const ctx: RlsFixtureContext = { userId, organizationId: orgId, businessId: bizId, role: "OWNER" };

describe("whatsapp.send_template workflow node (publish + runtime, fakes only)", () => {
  let channelId = "";
  let conversationId = "";
  let approvedTplId = "";
  let pausedTplId = "";
  const phone = `+1555800${suffix.slice(0, 4)}`;

  beforeAll(async () => {
    await seedWorkspace({ userId, email: `${userId}@example.test`, organizationId: orgId, businessId: bizId, name: `WTN ${suffix}` });
    await tenantTransaction(ctx, async (tx) => {
      const ch = await tx.whatsAppChannel.create({
        data: { businessId: bizId, phoneNumberId: `pn_wtn_${suffix}`, connectionStatus: "CONNECTED" },
      });
      channelId = ch.id;
      const approved = await tx.whatsAppTemplate.create({
        data: {
          organizationId: orgId,
          businessId: bizId,
          channelId,
          wabaId: `waba_wtn_${suffix}`,
          name: "welcome_tpl",
          language: "en_US",
          category: "UTILITY",
          status: "APPROVED",
          components: [{ type: "BODY", text: "Hi {{1}}, welcome!" }],
        },
      });
      approvedTplId = approved.id;
      const paused = await tx.whatsAppTemplate.create({
        data: {
          organizationId: orgId,
          businessId: bizId,
          channelId,
          wabaId: `waba_wtn_${suffix}`,
          name: "paused_tpl",
          language: "en_US",
          category: "UTILITY",
          status: "PAUSED",
          components: [{ type: "BODY", text: "Hi {{1}}" }],
        },
      });
      pausedTplId = paused.id;
    });

    await workerTransaction({ ...ctx, channelId }, async (tx) => {
      const conv = await tx.conversation.create({
        data: { businessId: bizId, whatsappChannelId: channelId, customerPhone: phone, customerName: "Dana" },
      });
      conversationId = conv.id;
    });
  });

  afterAll(async () => {
    await cleanupOrganizations([orgId], [userId]);
  });

  function makeWorkflowDefinition(templateId: string, bodyParams: string[]) {
    return {
      nodes: [
        { id: "trig", kind: "trigger.incoming_message", label: "Trigger", position: { x: 0, y: 0 }, config: {} },
        {
          id: "tpl",
          kind: "whatsapp.send_template",
          label: "Send template",
          position: { x: 200, y: 0 },
          config: { templateId, bodyParams },
        },
        { id: "end", kind: "conversation.end", label: "End", position: { x: 400, y: 0 }, config: {} },
      ],
      edges: [
        { id: "e1", source: "trig", target: "tpl" },
        { id: "e2", source: "tpl", target: "end" },
      ],
    };
  }

  it("validates APPROVED template and parameter count at publish time", async () => {
    const wfPaused = await tenantTransaction(ctx, (tx) =>
      tx.automationWorkflow.create({
        data: {
          organizationId: orgId,
          businessId: bizId,
          name: "Paused tpl flow",
          draftDefinition: makeWorkflowDefinition(pausedTplId, ["{{customerName}}"]),
        },
      }),
    );
    await expect(tenantTransaction(ctx, (tx) => publishWorkflow(tx, ctx, wfPaused.id))).rejects.toBeInstanceOf(WorkflowServiceError);

    const wfBadParams = await tenantTransaction(ctx, (tx) =>
      tx.automationWorkflow.create({
        data: {
          organizationId: orgId,
          businessId: bizId,
          name: "Bad params flow",
          draftDefinition: makeWorkflowDefinition(approvedTplId, []),
        },
      }),
    );
    await expect(tenantTransaction(ctx, (tx) => publishWorkflow(tx, ctx, wfBadParams.id))).rejects.toBeInstanceOf(WorkflowServiceError);

    const wfValid = await tenantTransaction(ctx, (tx) =>
      tx.automationWorkflow.create({
        data: {
          organizationId: orgId,
          businessId: bizId,
          name: "Valid tpl flow",
          draftDefinition: makeWorkflowDefinition(approvedTplId, ["{{customerName}}"]),
        },
      }),
    );
    const published = await tenantTransaction(ctx, (tx) => publishWorkflow(tx, ctx, wfValid.id));
    expect(published.version.version).toBe(1);
  });

  it("fails runtime execution with clear reason without opt-in, and enqueues outbox template job when opted in", async () => {
    await expect(
      workerTransaction({ ...ctx, channelId }, (tx) =>
        executeSendTemplateNode(tx, ctx, {
          channelId,
          conversationId,
          customerName: "Dana",
          customerPhone: phone,
          executionId: `exec_noopt_${suffix}`,
          nodeId: "tpl",
          config: { templateId: approvedTplId, bodyParams: ["{{customerName}}"] },
        }),
      ),
    ).rejects.toBeInstanceOf(WorkflowTemplateNodeError);

    await tenantTransaction(ctx, (tx) =>
      recordWhatsAppOptIn(tx, ctx, { phone, source: "web_form", evidenceNote: "Consent" }),
    );

    const res = await workerTransaction({ ...ctx, channelId }, (tx) =>
      executeSendTemplateNode(tx, ctx, {
        channelId,
        conversationId,
        customerName: "Dana",
        customerPhone: phone,
        executionId: `exec_ok_${suffix}`,
        nodeId: "tpl",
        config: { templateId: approvedTplId, bodyParams: ["{{customerName}}"] },
      }),
    );
    expect(res.queued).toBe(true);
    expect(res.templateName).toBe("welcome_tpl");
  });
});
