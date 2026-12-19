import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { chunkKnowledgeText } from "@/lib/ai/services/knowledge-service";
import { encryptWhatsAppToken } from "@/lib/whatsapp/credential-service";
import { recordDomainEvent } from "@/lib/automation/events/domain-event-writer";

const migrationUrl = process.env.MIGRATION_TEST_DATABASE_URL;
const directUrl = migrationUrl ? new URL(migrationUrl) : null;
if (!directUrl || directUrl.hostname !== "127.0.0.1" || directUrl.port !== "55439" || directUrl.pathname !== "/whatsapp_ai_receptionist") throw new Error("Refusing to seed outside the retained isolated Phase 6.3A database at 127.0.0.1:55439.");
const password = process.env.PHASE634_QA_PASSWORD;
if (!password) throw new Error("PHASE634_QA_PASSWORD is required.");
const migrator = new PrismaClient({ adapter: new PrismaPg({ connectionString: migrationUrl!, max: 2 }) });
const fixtureSuffix = randomUUID().slice(0, 8);
const ownerEmail = `phase634-owner-${fixtureSuffix}@example.invalid`;
const ownerBEmail = `phase634-owner-b-${fixtureSuffix}@example.invalid`;

async function makeWorkflow(context: { organizationId: string; businessId: string }, input: { name: string; priority: number; nodes: unknown[]; edges: unknown[] }) {
  return migrator.$transaction(async (tx) => {
    const definition = { nodes: input.nodes, edges: input.edges };
    const workflow = await tx.automationWorkflow.create({ data: { organizationId: context.organizationId, businessId: context.businessId, name: input.name, priority: input.priority, draftDefinition: definition as never } });
    const version = await tx.automationWorkflowVersion.create({ data: { workflowId: workflow.id, version: 1, definition: definition as never } });
    await tx.automationWorkflow.update({ where: { id: workflow.id }, data: { status: "ACTIVE", activeVersion: version.version } });
    return { workflowId: workflow.id, versionId: version.id };
  });
}

async function createUserAndWorkspace(email: string, name: string, organizationName: string) {
  const userId = `phase634_${randomUUID().replaceAll("-", "")}`;
  const orgId = `phase634_${randomUUID().replaceAll("-", "")}`;
  const businessId = `phase634_${randomUUID().replaceAll("-", "")}`;
  const user = await migrator.user.create({ data: { id: userId, email, name, passwordHash: await bcrypt.hash(password!, 10) } });
  const organization = await migrator.organization.create({ data: { id: orgId, name: organizationName } });
  await migrator.organizationMember.create({ data: { organizationId: orgId, userId: user.id, role: "OWNER" } });
  const business = await migrator.business.create({ data: { id: businessId, organizationId: orgId, name: organizationName, category: "Synthetic QA", timezone: "UTC",
    botSetting: { create: { autoReplyEnabled: true, servicesOffered: "Repairs", escalationMessage: "A teammate will follow up.", toneOfVoice: "Friendly" } } } });
  return { userId, organizationId: organization.id, businessId: business.id };
}

async function cleanup() {
  const users = await migrator.user.findMany({ where: { email: { startsWith: "phase634-owner" } }, select: { id: true } });
  const memberships = await migrator.organizationMember.findMany({ where: { userId: { in: users.map(({ id }) => id) } }, select: { organizationId: true } });
  if (memberships.length) await migrator.organization.deleteMany({ where: { id: { in: memberships.map(({ organizationId }) => organizationId) } } });
  if (users.length) await migrator.user.deleteMany({ where: { id: { in: users.map(({ id }) => id) } } });
}

async function seed() {
  await cleanup();
  const owner = await createUserAndWorkspace(ownerEmail, "Phase 6.3A.4 QA Owner", "Phase 6.3A.4 Synthetic Repair Studio");
  const ownerB = await createUserAndWorkspace(ownerBEmail, "Phase 6.3A.4 QA Owner B", "Phase 6.3A.4 Synthetic Tenant B");
  const ctx = { organizationId: owner.organizationId, businessId: owner.businessId };
  const encryption = encryptWhatsAppToken({ token: "synthetic-no-network-token", channelId: `phase634_channel_${owner.businessId}`, businessId: owner.businessId });
  const channel = await migrator.whatsAppChannel.create({ data: { id: `phase634_channel_${owner.businessId}`, businessId: owner.businessId, phoneNumberId: `phase634_phone_${owner.businessId}`, displayName: "Synthetic QA only", connectionStatus: "CONNECTED", ...encryption } });
  const phone = "15551234567";
  const contact = await migrator.contact.create({ data: { businessId: owner.businessId, phone, name: "Synthetic Repair Customer" } });
  const conversation = await migrator.conversation.create({ data: { businessId: owner.businessId, customerPhone: phone, customerName: "Synthetic Repair Customer", contactId: contact.id, whatsappChannelId: channel.id } });
  await migrator.businessNotification.createMany({ data: [1, 2].map((index) => ({
    organizationId: owner.organizationId, businessId: owner.businessId, recipientUserId: owner.userId,
    conversationId: conversation.id, type: "WORKFLOW_ALERT" as const,
    title: `Phase 6.3A.5 synthetic notification ${index}`, body: "Synthetic inbox status test; no customer message was sent.",
    href: `/conversations/${conversation.id}`, idempotencyKey: `phase635-browser-notification-${owner.businessId}-${index}`,
  })) });
  const tag = await migrator.contactTag.create({ data: { businessId: owner.businessId, name: "Phase 634 loop marker", nameNormalized: "phase 634 loop marker", color: "#308866" } });
  const assignment = await migrator.contactTagAssignment.create({ data: { businessId: owner.businessId, contactId: contact.id, tagId: tag.id } });

  const aiWorkflow = await makeWorkflow(ctx, { name: "Phase 6.3A.4 grounded AI timeline", priority: 1, nodes: [
    { id: "trigger", kind: "trigger.incoming_message", label: "Incoming repair question", position: { x: 0, y: 0 }, config: {} },
    { id: "condition", kind: "condition.keyword", label: "Check repair hours request", position: { x: 180, y: 0 }, config: { keyword: "repair hours" } },
    { id: "ai", kind: "ai.reply", label: "Answer from knowledge", position: { x: 360, y: 0 }, config: {} },
    { id: "lead", kind: "crm.capture_lead", label: "Capture repair lead", position: { x: 540, y: 0 }, config: { serviceNeeded: "Repair" } },
    { id: "notify", kind: "conversation.notify_team", label: "Notify the team", position: { x: 720, y: 0 }, config: { title: "Synthetic repair inquiry", body: "Review the synthetic repair-hours question.", audience: "OWNERS_ADMINS" } },
    { id: "end", kind: "conversation.end", label: "Complete", position: { x: 900, y: 0 }, config: {} },
  ], edges: [
    { id: "a", source: "trigger", target: "condition" }, { id: "b", source: "condition", target: "ai", sourceHandle: "true" },
    { id: "c", source: "condition", target: "end", sourceHandle: "false" }, { id: "d", source: "ai", target: "lead" },
    { id: "e", source: "lead", target: "notify" }, { id: "f", source: "notify", target: "end" },
  ] });
  const loopRemove = await makeWorkflow(ctx, { name: "Phase 6.3A.4 cycle A remove marker", priority: 2, nodes: [
    { id: "trigger", kind: "trigger.domain_event", label: "Tag added event", position: { x: 0, y: 0 }, config: { eventType: "CONTACT_TAG_ADDED" } },
    { id: "remove", kind: "crm.remove_contact_tag", label: "Remove marker", position: { x: 180, y: 0 }, config: { tagId: tag.id } },
    { id: "end", kind: "conversation.end", label: "Complete", position: { x: 360, y: 0 }, config: {} },
  ], edges: [{ id: "a", source: "trigger", target: "remove" }, { id: "b", source: "remove", target: "end" }] });
  const loopAdd = await makeWorkflow(ctx, { name: "Phase 6.3A.4 cycle B restore marker", priority: 2, nodes: [
    { id: "trigger", kind: "trigger.domain_event", label: "Tag removed event", position: { x: 0, y: 0 }, config: { eventType: "CONTACT_TAG_REMOVED" } },
    { id: "add", kind: "crm.add_contact_tag", label: "Restore marker", position: { x: 180, y: 0 }, config: { tagId: tag.id } },
    { id: "end", kind: "conversation.end", label: "Complete", position: { x: 360, y: 0 }, config: {} },
  ], edges: [{ id: "a", source: "trigger", target: "add" }, { id: "b", source: "add", target: "end" }] });
  const unrelated = await makeWorkflow(ctx, { name: "Phase 6.3A.4 unrelated contact workflow", priority: 3, nodes: [
    { id: "trigger", kind: "trigger.domain_event", label: "New contact event", position: { x: 0, y: 0 }, config: { eventType: "CONTACT_CREATED" } },
    { id: "notify", kind: "conversation.notify_team", label: "Notify owner", position: { x: 180, y: 0 }, config: { title: "Unrelated event continues", body: "A synthetic unrelated contact event continued.", audience: "OWNERS_ADMINS" } },
    { id: "end", kind: "conversation.end", label: "Complete", position: { x: 360, y: 0 }, config: {} },
  ], edges: [{ id: "a", source: "trigger", target: "notify" }, { id: "b", source: "notify", target: "end" }] });

  const knowledgeText = "Repair hours are Monday through Friday from 9 AM to 5 PM. We repair household coffee machines and small kitchen appliances at 14 Cedar Lane.";
  const document = await migrator.knowledgeDocument.create({ data: { businessId: owner.businessId, title: "Phase 6.3A.4 Repair hours and service area", category: "Hours", sourceType: "TEXT", sourceName: "Synthetic QA fixture", content: knowledgeText, status: "READY", enabled: true } });
  await migrator.knowledgeChunk.createMany({ data: chunkKnowledgeText(knowledgeText).map((content, chunkIndex) => ({ businessId: owner.businessId, documentId: document.id, chunkIndex, content })) });

  await migrator.$transaction(async (tx) => {
    await recordDomainEvent(tx, ctx, { eventType: "CONTACT_TAG_ADDED", sourceType: "ContactTagAssignment", sourceId: assignment.id, stateChangeId: assignment.id, sourceKind: "HUMAN",
      payload: { contactId: contact.id, tagId: tag.id, assignmentId: assignment.id } });
    const unrelatedContact = await tx.contact.create({ data: { businessId: owner.businessId, phone: "15559876543", name: "Unrelated synthetic contact" } });
    await recordDomainEvent(tx, ctx, { eventType: "CONTACT_CREATED", sourceType: "Contact", sourceId: unrelatedContact.id, stateChangeId: unrelatedContact.id, sourceKind: "HUMAN",
      payload: { contactId: unrelatedContact.id, phone: unrelatedContact.phone, name: unrelatedContact.name, conversationId: null } });
  });
  const chunk = await migrator.knowledgeChunk.findFirstOrThrow({ where: { documentId: document.id }, select: { id: true } });
  process.stdout.write(JSON.stringify({ ownerEmail, ownerBEmail, ownerId: owner.userId, ownerBId: ownerB.userId, organizationId: owner.organizationId, ownerBOrganizationId: ownerB.organizationId,
    businessId: owner.businessId, businessBId: ownerB.businessId, workflowId: aiWorkflow.workflowId, loopRemoveWorkflowId: loopRemove.workflowId, loopAddWorkflowId: loopAdd.workflowId,
    unrelatedWorkflowId: unrelated.workflowId, channelId: channel.id, phoneNumberId: channel.phoneNumberId, conversationId: conversation.id, customerPhone: phone,
    contactId: contact.id, contactTagId: tag.id, initialTagEventId: assignment.id, knowledgeDocumentId: document.id, knowledgeDocumentTitle: document.title, knowledgeChunkId: chunk.id }) + "\n");
}

try { if (process.argv.includes("--cleanup")) await cleanup(); else await seed(); }
finally { await migrator.$disconnect(); }
