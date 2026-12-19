import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => ({ getServerSession: vi.fn() }));
vi.mock("next-auth", () => ({ getServerSession: authMock.getServerSession }));

import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { workerPrisma } from "@/lib/database/worker-db";
import { withTenantContext } from "@/lib/database/tenant-context";
import { createKnowledgeDocument } from "@/lib/ai/services/knowledge-service";
import { cleanupOrganizations, fixturePrisma, seedUser, seedWorkspace, tenantTransaction, workerTransaction, type RlsFixtureContext } from "@/tests/rls-test-helpers";
import { createTemplateDefinition } from "@/lib/automation/workflow-templates";
import { processInboundAutomation } from "@/lib/automation/engine/workflow-executor";

const suffix = randomUUID();
const ids = {
  orgA: `rls-org-a-${suffix}`, orgB: `rls-org-b-${suffix}`,
  businessA: `rls-business-a-${suffix}`, businessB: `rls-business-b-${suffix}`,
  ownerA: `rls-owner-a-${suffix}`, ownerB: `rls-owner-b-${suffix}`,
  adminA: `rls-admin-a-${suffix}`, agentA: `rls-agent-a-${suffix}`,
  adminB: `rls-admin-b-${suffix}`, agentB: `rls-agent-b-${suffix}`,
  switchUser: `rls-switch-${suffix}`,
  channelA: `rls-channel-a-${suffix}`, channelB: `rls-channel-b-${suffix}`,
};
let ctxA: RlsFixtureContext;
let ctxB: RlsFixtureContext;
let conversationA = "";
let conversationUnassignedA = "";
let conversationB = "";
let leadA = "";
let leadB = "";
let bookingB = "";
let documentB = "";
let chunkB = "";
let messageB = "";
let usageB = "";
let outboundB = "";
let workflowB = "";
const cleanupUserIds = [ids.ownerA, ids.ownerB, ids.adminA, ids.agentA, ids.adminB, ids.agentB, ids.switchUser];
const organizations = [ids.orgA, ids.orgB];

function session(userId: string, organizationId: string) {
  authMock.getServerSession.mockResolvedValue({ user: { id: userId, organizationId }, expires: new Date(Date.now() + 60_000).toISOString() });
}

async function seedTenantFixtures(context: RlsFixtureContext, channelId: string, customer: string) {
  await tenantTransaction(context, async (tx) => {
    await tx.whatsAppChannel.create({ data: { id: channelId, businessId: context.businessId, phoneNumberId: `synthetic_${suffix}_${channelId}`, connectionStatus: "CONNECTED" } });
    await tx.fAQ.create({ data: { businessId: context.businessId, question: `Hours ${customer}`, answer: "Open every day", isActive: true } });
    const document = await createKnowledgeDocument({ tx, context, title: `Info ${customer}`, sourceType: "TEXT", content: `Synthetic private fact for ${customer} is 400.` });
    if (customer === "B") { documentB = document.id; chunkB = (await tx.knowledgeChunk.findFirstOrThrow({ where: { documentId: document.id }, select: { id: true } })).id; }
  });
  const conversations = await workerTransaction({ ...context, channelId }, async (tx) => {
    const assigned = await tx.conversation.create({ data: { businessId: context.businessId, whatsappChannelId: channelId, customerPhone: `+1555${customer}001`, ...(customer === "A" ? { assignedToUserId: ids.agentA } : {}) } });
    const unassigned = customer === "A" ? await tx.conversation.create({ data: { businessId: context.businessId, whatsappChannelId: channelId, customerPhone: `+1555${customer}002` } }) : null;
    const message = await tx.message.create({ data: { businessId: context.businessId, conversationId: assigned.id, whatsappChannelId: channelId, direction: "INBOUND", role: "CUSTOMER", content: `Private message ${customer}`, deliveryStatus: "RECEIVED" } });
    const lead = await tx.lead.create({ data: { businessId: context.businessId, conversationId: assigned.id, phone: `+1555${customer}003`, name: `Lead ${customer}` } });
    const booking = await tx.bookingRequest.create({ data: { businessId: context.businessId, conversationId: assigned.id, phone: `+1555${customer}004`, name: `Booking ${customer}` } });
    const outboundMessage = await tx.message.create({ data: { businessId: context.businessId, conversationId: assigned.id, whatsappChannelId: channelId, direction: "OUTBOUND", role: "HUMAN", content: `Outbox ${customer}` } });
    const job = await tx.outboundMessageJob.create({ data: { organizationId: context.organizationId, businessId: context.businessId, channelId, conversationId: assigned.id, messageId: outboundMessage.id, idempotencyKey: `rls-outbound:${suffix}:${customer}` } });
    return { assigned, unassigned, message, lead, booking, job };
  });
  if (customer === "A") { conversationA = conversations.assigned.id; conversationUnassignedA = conversations.unassigned!.id; leadA = conversations.lead.id; }
  else { conversationB = conversations.assigned.id; messageB = conversations.message.id; leadB = conversations.lead.id; bookingB = conversations.booking.id; outboundB = conversations.job.id; }
  await tenantTransaction(context, async (tx) => {
    const usage = await tx.aIUsageRecord.create({ data: { organizationId: context.organizationId, businessId: context.businessId, source: "PLAYGROUND", provider: "synthetic-test", status: "SUCCESS" } });
    if (customer === "B") usageB = usage.id;
    const workflow = await tx.automationWorkflow.create({ data: {
      organizationId: context.organizationId, businessId: context.businessId, name: `Synthetic workflow ${customer}`,
      draftDefinition: createTemplateDefinition("general") as never,
    } });
    if (customer === "B") workflowB = workflow.id;
  });
}

describe("PostgreSQL RLS tenant isolation with restricted roles", () => {
  beforeAll(async () => {
    await seedWorkspace({ userId: ids.ownerA, email: `owner-a-${suffix}@rls.test`, organizationId: ids.orgA, businessId: ids.businessA, name: "Synthetic Tenant A" });
    await seedWorkspace({ userId: ids.ownerB, email: `owner-b-${suffix}@rls.test`, organizationId: ids.orgB, businessId: ids.businessB, name: "Synthetic Tenant B" });
    await Promise.all([
      seedUser({ id: ids.adminA, email: `admin-a-${suffix}@rls.test` }), seedUser({ id: ids.agentA, email: `agent-a-${suffix}@rls.test` }),
      seedUser({ id: ids.adminB, email: `admin-b-${suffix}@rls.test` }), seedUser({ id: ids.agentB, email: `agent-b-${suffix}@rls.test` }),
      seedUser({ id: ids.switchUser, email: `switch-${suffix}@rls.test` }),
    ]);
    ctxA = { userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" };
    ctxB = { userId: ids.ownerB, organizationId: ids.orgB, businessId: ids.businessB, role: "OWNER" };
    const usageDate = new Date().toISOString().slice(0, 10);
    await tenantTransaction(ctxA, (tx) => tx.aIUsageCounter.createMany({ data: [
      { dateKey: usageDate, scopeKey: "global" }, { dateKey: usageDate, scopeKey: `org:${ids.orgA}` },
    ], skipDuplicates: true }));
    await tenantTransaction(ctxB, (tx) => tx.aIUsageCounter.createMany({ data: [
      { dateKey: usageDate, scopeKey: "global" }, { dateKey: usageDate, scopeKey: `org:${ids.orgB}` },
    ], skipDuplicates: true }));
    await Promise.all([
      tenantTransaction(ctxA, async (tx) => {
        await tx.organizationMember.createMany({ data: [{ organizationId: ids.orgA, userId: ids.adminA, role: "ADMIN" }, { organizationId: ids.orgA, userId: ids.agentA, role: "AGENT" }, { organizationId: ids.orgA, userId: ids.switchUser, role: "AGENT" }] });
      }),
      tenantTransaction(ctxB, async (tx) => {
        await tx.organizationMember.createMany({ data: [{ organizationId: ids.orgB, userId: ids.adminB, role: "ADMIN" }, { organizationId: ids.orgB, userId: ids.agentB, role: "AGENT" }, { organizationId: ids.orgB, userId: ids.switchUser, role: "AGENT" }] });
      }),
    ]);
    await seedTenantFixtures(ctxA, ids.channelA, "A");
    await seedTenantFixtures(ctxB, ids.channelB, "B");
    await tenantTransaction(ctxA, async (tx) => tx.organizationMember.update({ where: { organizationId_userId: { organizationId: ids.orgA, userId: ids.switchUser } }, data: { role: "AGENT" } }));
  }, 30_000);

  afterAll(async () => {
    await fixturePrisma().aIUsageCounter.deleteMany({ where: { scopeKey: { in: ["global", `org:${ids.orgA}`, `org:${ids.orgB}`] }, dateKey: new Date().toISOString().slice(0, 10) } });
    await cleanupOrganizations(organizations, cleanupUserIds);
  });

  it("fails closed without context and reveals only the active tenant under runtime", async () => {
    expect(await prisma.business.count()).toBe(0);
    expect(await prisma.conversation.count()).toBe(0);
    expect(await prisma.message.count()).toBe(0);
    await tenantTransaction(ctxA, async (tx) => {
      expect(await tx.business.findUnique({ where: { id: ids.businessA }, select: { id: true } })).toEqual({ id: ids.businessA });
      expect(await tx.business.findUnique({ where: { id: ids.businessB }, select: { id: true } })).toBeNull();
      expect(await tx.whatsAppChannel.findUnique({ where: { id: ids.channelB }, select: { id: true } })).toBeNull();
      expect(await tx.conversation.findUnique({ where: { id: conversationB }, select: { id: true } })).toBeNull();
      expect(await tx.message.findUnique({ where: { id: messageB }, select: { id: true } })).toBeNull();
      expect(await tx.knowledgeDocument.findUnique({ where: { id: documentB }, select: { id: true } })).toBeNull();
      expect(await tx.knowledgeChunk.findUnique({ where: { id: chunkB }, select: { id: true } })).toBeNull();
      expect(await tx.lead.findUnique({ where: { id: leadB }, select: { id: true } })).toBeNull();
      expect(await tx.bookingRequest.findUnique({ where: { id: bookingB }, select: { id: true } })).toBeNull();
      expect(await tx.aIUsageRecord.findUnique({ where: { id: usageB }, select: { id: true } })).toBeNull();
      expect(await tx.outboundMessageJob.findUnique({ where: { id: outboundB }, select: { id: true } })).toBeNull();
      expect(await tx.automationWorkflow.findUnique({ where: { id: workflowB }, select: { id: true } })).toBeNull();
      const counters = await tx.aIUsageCounter.findMany({ select: { scopeKey: true }, orderBy: { scopeKey: "asc" } });
      expect(counters.map((row) => row.scopeKey)).toEqual([`org:${ids.orgA}`, "global"].sort());
    });
  });

  it("blocks cross-tenant inserts, while updates and deletes affect zero foreign rows", async () => {
    await expect(tenantTransaction(ctxA, (tx) => tx.lead.create({ data: { businessId: ids.businessB, phone: "+15550000009" } }))).rejects.toBeDefined();
    await expect(tenantTransaction(ctxA, (tx) => tx.message.create({ data: { businessId: ids.businessA, conversationId: conversationB, direction: "OUTBOUND", role: "HUMAN", content: "forged relation" } }))).rejects.toBeDefined();
    await expect(tenantTransaction(ctxA, (tx) => tx.conversation.create({ data: { businessId: ids.businessA, whatsappChannelId: ids.channelB, customerPhone: "+15550000010" } }))).rejects.toBeDefined();
    await expect(tenantTransaction(ctxA, (tx) => tx.bookingRequest.create({ data: { businessId: ids.businessA, conversationId: conversationB, phone: "+15550000011" } }))).rejects.toBeDefined();
    await tenantTransaction(ctxA, async (tx) => {
      expect(await tx.lead.updateMany({ where: { id: leadB }, data: { status: "CLOSED" } })).toEqual({ count: 0 });
      expect(await tx.lead.deleteMany({ where: { id: leadB } })).toEqual({ count: 0 });
    });
    await tenantTransaction(ctxB, async (tx) => expect(await tx.lead.findUniqueOrThrow({ where: { id: leadB }, select: { status: true } })).toEqual({ status: "NEW" }));
  });

  it("isolates workflow definitions and execution history by business", async () => {
    await expect(tenantTransaction(ctxA, (tx) => tx.automationWorkflow.create({ data: {
      organizationId: ids.orgB, businessId: ids.businessB, name: "forged workflow",
      draftDefinition: createTemplateDefinition("general") as never,
    } }))).rejects.toBeDefined();
    await tenantTransaction(ctxA, async (tx) => {
      expect(await tx.automationWorkflow.findUnique({ where: { id: workflowB }, select: { id: true } })).toBeNull();
      expect(await tx.automationExecution.count({ where: { businessId: ids.businessB } })).toBe(0);
      expect(await tx.automationWorkflow.updateMany({ where: { id: workflowB }, data: { name: "changed" } })).toEqual({ count: 0 });
      expect(await tx.automationWorkflow.deleteMany({ where: { id: workflowB } })).toEqual({ count: 0 });
    });
    await tenantTransaction(ctxB, async (tx) => {
      expect(await tx.automationWorkflow.findUniqueOrThrow({ where: { id: workflowB }, select: { name: true } })).toEqual({ name: "Synthetic workflow B" });
    });
  });

  it("executes the pinned incoming workflow once and queues replies through the outbox", async () => {
    const definition = {
      nodes: [
        { id: "start", kind: "trigger.incoming_message", label: "Incoming", position: { x: 0, y: 0 }, config: {} },
        { id: "lead", kind: "crm.capture_lead", label: "Capture lead", position: { x: 180, y: 0 }, config: { serviceNeeded: "Automation test" } },
        { id: "lead-update", kind: "crm.update_lead", label: "Update lead", position: { x: 330, y: 0 }, config: { serviceNeeded: "Qualified automation test", status: "CONTACTED" } },
        { id: "booking", kind: "booking.create_request", label: "Booking request", position: { x: 480, y: 0 }, config: { serviceRequested: "Automation test" } },
        { id: "booking-update", kind: "booking.update_request", label: "Update booking request", position: { x: 630, y: 0 }, config: { preferredDateText: "next week", status: "CONTACTED" } },
        { id: "reply", kind: "whatsapp.send_text", label: "Reply", position: { x: 780, y: 0 }, config: { text: "Thanks for messaging {{businessName}}." } },
        { id: "end", kind: "conversation.end", label: "Finish", position: { x: 930, y: 0 }, config: {} },
      ],
      edges: [{ id: "a", source: "start", target: "lead" }, { id: "b", source: "lead", target: "lead-update" }, { id: "c", source: "lead-update", target: "booking" }, { id: "d", source: "booking", target: "booking-update" }, { id: "e", source: "booking-update", target: "reply" }, { id: "f", source: "reply", target: "end" }],
    };
    const workflowId = await tenantTransaction(ctxA, async (tx) => {
      const workflow = await tx.automationWorkflow.create({ data: {
        organizationId: ids.orgA, businessId: ids.businessA, name: "Synthetic execution flow", draftDefinition: definition as never,
      } });
      await tx.automationWorkflowVersion.create({ data: { workflowId: workflow.id, version: 1, definition: definition as never } });
      await tx.automationWorkflow.update({ where: { id: workflow.id }, data: { status: "ACTIVE", activeVersion: 1 } });
      return workflow.id;
    });
    const externalMessageId = `automation-inbound-${suffix}`;
    await workerTransaction({ ...ctxA, channelId: ids.channelA }, (tx) => tx.message.create({ data: {
      businessId: ids.businessA, conversationId: conversationA, whatsappChannelId: ids.channelA,
      channelMessageId: externalMessageId, direction: "INBOUND", role: "CUSTOMER", content: "Please help.", deliveryStatus: "RECEIVED",
    } }));
    const message = { phoneNumberId: `synthetic_${suffix}_${ids.channelA}`, customerPhone: "+15551234567", customerName: "Test guest", externalMessageId, messageType: "text", text: "Please help.", providerTimestamp: new Date() };
    const first = await processInboundAutomation({ phoneNumberId: message.phoneNumberId, conversationId: conversationA, message });
    expect(first).toMatchObject({ matched: true, status: "SUCCEEDED" });
    const queued = await workerTransaction({ ...ctxA, channelId: ids.channelA }, async (tx) => {
      const execution = await tx.automationExecution.findFirstOrThrow({ where: { workflowId, triggerEventId: externalMessageId } });
      const job = await tx.outboundMessageJob.findFirstOrThrow({ where: { idempotencyKey: `automation:${execution.id}:reply` }, include: { message: { select: { content: true } } } });
      const leads = await tx.lead.findMany({ where: { businessId: ids.businessA, conversationId: conversationA, serviceNeeded: "Qualified automation test" } });
      const bookings = await tx.bookingRequest.findMany({ where: { businessId: ids.businessA, conversationId: conversationA, serviceRequested: "Automation test" } });
      return { execution, job, leads, bookings };
    });
    expect(queued.execution.workflowVersionId).toBeTruthy();
    expect(queued.job.message.content).toBe("Thanks for messaging Synthetic Tenant A.");
    expect(queued.leads).toHaveLength(1);
    expect(queued.leads[0].status).toBe("CONTACTED");
    expect(queued.bookings).toHaveLength(1);
    expect(queued.bookings[0].status).toBe("CONTACTED");
    await workerTransaction({ ...ctxA, channelId: ids.channelA }, async (tx) => {
      await tx.automationExecution.update({ where: { id: queued.execution.id }, data: { status: "FAILED", attempts: 1, completedAt: new Date(), errorCode: "node_execution_failed" } });
      await tx.automationExecutionStep.update({ where: { executionId_nodeId: { executionId: queued.execution.id, nodeId: "lead-update" } }, data: { status: "FAILED", attempts: 1, completedAt: new Date(), errorCode: "node_execution_failed" } });
    });
    const repeated = await processInboundAutomation({ phoneNumberId: message.phoneNumberId, conversationId: conversationA, message });
    expect(repeated).toMatchObject({ matched: true, status: "SUCCEEDED" });
    await workerTransaction({ ...ctxA, channelId: ids.channelA }, async (tx) => {
      expect(await tx.outboundMessageJob.count({ where: { idempotencyKey: { startsWith: `automation:${queued.execution.id}:` } } })).toBe(1);
      expect(await tx.lead.count({ where: { businessId: ids.businessA, conversationId: conversationA, serviceNeeded: "Qualified automation test" } })).toBe(1);
      expect(await tx.bookingRequest.count({ where: { businessId: ids.businessA, conversationId: conversationA, serviceRequested: "Automation test" } })).toBe(1);
    });
  });

  it("allows owners and admins their organization data and keeps agents assignment-scoped", async () => {
    const adminA = { ...ctxA, userId: ids.adminA, role: "ADMIN" as const };
    const agentA = { ...ctxA, userId: ids.agentA, role: "AGENT" as const };
    const ownerBReads = await tenantTransaction(ctxB, (tx) => tx.business.findUnique({ where: { id: ids.businessB }, select: { id: true } }));
    expect(ownerBReads?.id).toBe(ids.businessB);
    await tenantTransaction(adminA, async (tx) => {
      expect(await tx.fAQ.count({ where: { businessId: ids.businessA } })).toBeGreaterThan(0);
      expect(await tx.lead.findUnique({ where: { id: leadA }, select: { id: true } })).not.toBeNull();
    });
    await tenantTransaction(agentA, async (tx) => {
      const conversations = await tx.conversation.findMany({ where: { businessId: ids.businessA }, select: { id: true } });
      expect(conversations.map((item) => item.id)).toEqual([conversationA]);
      expect(await tx.message.findMany({ where: { businessId: ids.businessA, conversationId: conversationUnassignedA } })).toEqual([]);
    });
  });

  it("denies tenant data to an unscoped worker and permits only the derived business context", async () => {
    expect(await workerPrisma.business.count()).toBe(0);
    expect(await workerPrisma.whatsAppChannel.count()).toBe(0);
    expect(await workerPrisma.knowledgeDocument.count()).toBe(0);
    expect(await workerPrisma.conversation.count()).toBe(0);
    await workerTransaction({ ...ctxA, channelId: ids.channelA }, async (tx) => {
      expect(await tx.business.findUnique({ where: { id: ids.businessA }, select: { id: true } })).not.toBeNull();
      expect(await tx.business.findUnique({ where: { id: ids.businessB }, select: { id: true } })).toBeNull();
      expect(await tx.knowledgeDocument.findMany({ select: { businessId: true } })).toEqual([{ businessId: ids.businessA }]);
    });
    const foreignJob = await workerPrisma.outboundMessageJob.findUniqueOrThrow({ where: { id: outboundB }, select: { organizationId: true, businessId: true, channelId: true, conversationId: true, messageId: true } });
    expect(await workerPrisma.outboundMessageJob.findUnique({ where: { id: outboundB }, select: { id: true } })).not.toBeNull();
    await expect(workerPrisma.outboundMessageJob.create({ data: { ...foreignJob, idempotencyKey: `forged-worker-job:${suffix}` } })).rejects.toBeDefined();
  });

  it("verifies workspace switching and revokes a removed membership on the next transaction", async () => {
    session(ids.switchUser, ids.orgA);
    const switched = await withTenantContext({ requestedOrganizationId: ids.orgB }, async (_tx, context) => context);
    expect(switched).toMatchObject({ userId: ids.switchUser, organizationId: ids.orgB, businessId: ids.businessB, role: "AGENT" });
    await tenantTransaction(ctxB, (tx) => tx.organizationMember.delete({ where: { organizationId_userId: { organizationId: ids.orgB, userId: ids.switchUser } } }));
    expect(await withTenantContext({ requestedOrganizationId: ids.orgB }, async () => true)).toBeNull();
  });

  it("keeps every classified tenant table enabled and forced with command policies", async () => {
    const tables = await prisma.$queryRaw<Array<{ tableName: string; enabled: boolean; forced: boolean; policies: number }>>`
      SELECT c.relname AS "tableName", c.relrowsecurity AS enabled, c.relforcerowsecurity AS forced,
        (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS policies
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = ANY(ARRAY[
        'User','Organization','OrganizationMember','Business','BotSetting','FAQ','WhatsAppChannel',
        'KnowledgeDocument','KnowledgeChunk','Conversation','Message','Lead','BookingRequest','AuditLog',
        'AIUsageRecord','AIUsageCounter','OutboundMessageJob','WebhookEvent',
        'AutomationWorkflow','AutomationWorkflowVersion','AutomationExecution','AutomationExecutionStep'
      ]) ORDER BY c.relname
    `;
      expect(tables).toHaveLength(22);
    expect(tables.every((table) => table.enabled && table.forced && table.policies > 0)).toBe(true);
  });
});
