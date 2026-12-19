import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { cleanupOrganizations, seedUser, seedWorkspace, tenantTransaction, workerTransaction, type RlsFixtureContext } from "@/tests/rls-test-helpers";
import { changeContactTag, createContactTag, upsertContactForConversation } from "@/lib/services/contact-service";
import { upsertBookingRequest, upsertLeadForConversation } from "@/lib/services/crm-service";
import { assignConversation, updateConversationState } from "@/lib/services/conversation-service";
import { processDomainEventBatch } from "@/lib/automation/engine/domain-event-executor";

const enabled = Boolean(process.env.RUNTIME_TEST_DATABASE_URL && process.env.WORKER_TEST_DATABASE_URL && process.env.MIGRATION_TEST_DATABASE_URL);
const suffix = randomUUID();
const ids = { ownerA: `event-owner-a-${suffix}`, ownerB: `event-owner-b-${suffix}`, agentA: `event-agent-a-${suffix}`, orgA: `event-org-a-${suffix}`, orgB: `event-org-b-${suffix}`, businessA: `event-business-a-${suffix}`, businessB: `event-business-b-${suffix}` };
const users = [ids.ownerA, ids.ownerB, ids.agentA];
const orgs = [ids.orgA, ids.orgB];
let ctxA: RlsFixtureContext;
let ctxB: RlsFixtureContext;

describe.skipIf(!enabled)("durable domain event processing under restricted RLS roles", () => {
  beforeAll(async () => {
    await seedWorkspace({ userId: ids.ownerA, email: `event-a-${suffix}@rls.test`, organizationId: ids.orgA, businessId: ids.businessA, name: "Event Tenant A" });
    await seedWorkspace({ userId: ids.ownerB, email: `event-b-${suffix}@rls.test`, organizationId: ids.orgB, businessId: ids.businessB, name: "Event Tenant B" });
    await seedUser({ id: ids.agentA, email: `event-agent-${suffix}@rls.test`, name: "Event Agent" });
    ctxA = { userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" };
    ctxB = { userId: ids.ownerB, organizationId: ids.orgB, businessId: ids.businessB, role: "OWNER" };
    await tenantTransaction(ctxA, (tx) => tx.organizationMember.create({ data: { organizationId: ids.orgA, userId: ids.agentA, role: "AGENT" } }));
  }, 30_000);

  afterAll(async () => cleanupOrganizations(orgs, users));

  it("writes CONTACT_CREATED transactionally, dispatches the pinned workflow once, and isolates tenant access", async () => {
    const definition = {
      nodes: [
        { id: "trigger", kind: "trigger.domain_event", label: "Contact created", position: { x: 0, y: 0 }, config: { eventType: "CONTACT_CREATED" } },
        { id: "notify", kind: "conversation.notify_team", label: "Notify team", position: { x: 180, y: 0 }, config: { title: "Contact created", body: "A new contact is ready for review.", audience: "OWNERS_ADMINS" } },
        { id: "end", kind: "conversation.end", label: "Complete", position: { x: 360, y: 0 }, config: {} },
      ],
      edges: [{ id: "a", source: "trigger", target: "notify" }, { id: "b", source: "notify", target: "end" }],
    };
    const workflow = await tenantTransaction(ctxA, async (tx) => {
      const created = await tx.automationWorkflow.create({ data: { organizationId: ids.orgA, businessId: ids.businessA, name: "Contact event flow", priority: 10, draftDefinition: definition as never } });
      await tx.automationWorkflowVersion.create({ data: { workflowId: created.id, version: 1, definition: definition as never } });
      return tx.automationWorkflow.update({ where: { id: created.id }, data: { status: "ACTIVE", activeVersion: 1 }, select: { id: true } });
    });

    const contact = await tenantTransaction(ctxA, (tx) => upsertContactForConversation(tx, ctxA, { phone: `+1555${suffix.replaceAll("-", "").slice(0, 9)}` }));
    await tenantTransaction(ctxA, (tx) => upsertContactForConversation(tx, ctxA, { phone: contact.phone, name: "Updated, not recreated" }));
    const channelId = `event-channel-${suffix}`;
    await tenantTransaction(ctxA, (tx) => tx.whatsAppChannel.create({ data: { id: channelId, businessId: ids.businessA, phoneNumberId: `synthetic_${suffix}`, connectionStatus: "CONNECTED" } }));
    const conversation = await workerTransaction({ ...ctxA, channelId }, (tx) => tx.conversation.create({ data: { businessId: ids.businessA, whatsappChannelId: channelId, contactId: contact.id, customerPhone: contact.phone, assignedToUserId: ids.agentA } }));
    const tag = await tenantTransaction(ctxA, (tx) => createContactTag(tx, ctxA, { name: `QA ${suffix.slice(0, 8)}` }));
    await workerTransaction({ ...ctxA, channelId }, async (tx) => {
      await upsertLeadForConversation(tx, ctxA, { conversationId: conversation.id, customerPhone: contact.phone, leadData: { name: contact.name, phone: contact.phone, serviceNeeded: "Consultation" } });
      await upsertBookingRequest(tx, ctxA, { conversationId: conversation.id, customerPhone: contact.phone, bookingData: { name: contact.name, phone: contact.phone, serviceRequested: "Consultation" } });
      await changeContactTag(tx, ctxA, { contactId: contact.id, tagId: tag.id, add: true });
      await changeContactTag(tx, ctxA, { contactId: contact.id, tagId: tag.id, add: false });
    });
    await tenantTransaction(ctxA, (tx) => assignConversation(tx, ctxA, conversation.id, null));
    await tenantTransaction(ctxA, (tx) => updateConversationState(tx, ctxA, { conversationId: conversation.id, status: "NEEDS_HUMAN" }));
    await tenantTransaction(ctxA, (tx) => updateConversationState(tx, ctxA, { conversationId: conversation.id, status: "CLOSED" }));
    const event = await tenantTransaction(ctxA, (tx) => tx.domainEvent.findFirstOrThrow({ where: { organizationId: ids.orgA, businessId: ids.businessA, sourceId: contact.id } }));
    expect(event).toMatchObject({ eventType: "CONTACT_CREATED", sourceKind: "EXTERNAL", status: "PENDING", workflowDepth: 0 });
    expect(await tenantTransaction(ctxA, (tx) => tx.domainEvent.count({ where: { sourceId: contact.id } }))).toBe(1);
    const eventTypes = await tenantTransaction(ctxA, (tx) => tx.domainEvent.findMany({ where: { businessId: ids.businessA }, select: { eventType: true } }));
    expect(new Set(eventTypes.map((item) => item.eventType))).toEqual(new Set(["CONTACT_CREATED", "LEAD_CREATED", "BOOKING_REQUEST_CREATED", "HUMAN_ASSISTANCE_REQUESTED", "CONVERSATION_ASSIGNED", "CONTACT_TAG_ADDED", "CONTACT_TAG_REMOVED", "CONVERSATION_STATUS_CHANGED"]));
    await expect(tenantTransaction(ctxB, (tx) => tx.domainEvent.findUnique({ where: { id: event.id } }))).resolves.toBeNull();
    await expect(tenantTransaction(ctxB, (tx) => tx.domainEvent.create({ data: {
      organizationId: ids.orgA, businessId: ids.businessA, eventId: `forged-${suffix}`, idempotencyKey: `forged-${suffix}`,
      eventType: "CONTACT_CREATED", sourceType: "Contact", sourceId: contact.id, payload: event.payload as never,
      sourceKind: "HUMAN", correlationId: `forged-${suffix}`,
    } }))).rejects.toBeDefined();

    const batch = await processDomainEventBatch(20);
    expect(batch.claimed).toBeGreaterThanOrEqual(8);
    expect(batch.results.every((item) => item.processed && !item.failed)).toBe(true);
    const result = await tenantTransaction(ctxA, async (tx) => {
      const persistedEvent = await tx.domainEvent.findUniqueOrThrow({ where: { id: event.id } });
      const execution = await tx.automationExecution.findFirstOrThrow({ where: { workflowId: workflow.id, domainEventId: event.id }, include: { steps: { orderBy: { startedAt: "asc" } } } });
      const notifications = await tx.businessNotification.count({ where: { automationExecutionId: execution.id } });
      return { persistedEvent, execution, notifications };
    });
    expect(result.persistedEvent.status).toBe("PROCESSED");
    expect(result.execution).toMatchObject({ status: "SUCCEEDED", eventType: "CONTACT_CREATED", sourceType: "Contact", workflowDepth: 0 });
    expect(result.execution.workflowVersionId).toBeTruthy();
    expect(result.execution.steps.map((step) => step.status)).toEqual(["SUCCEEDED", "SUCCEEDED", "SUCCEEDED"]);
    expect(result.notifications).toBe(1);
    expect(await processDomainEventBatch(10)).toMatchObject({ claimed: 0, results: [] });
  }, 30_000);
});
