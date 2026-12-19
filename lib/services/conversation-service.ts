import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantContext } from "@/lib/database/tenant-authorization";
import { enqueueOutboundMessage } from "@/lib/queue/outbound-outbox";
import { randomUUID } from "node:crypto";
import { createDomainEventNotifications } from "@/lib/services/notification-service";
import { DomainEventSourceKind } from "@/generated/prisma/client";
import { recordDomainEvent } from "@/lib/automation/events/domain-event-writer";
import type { DomainEventCause } from "@/lib/automation/events/domain-event-schema";

const agentFilter = (context: TenantContext) => context.role === "AGENT" ? { assignedToUserId: context.userId } : {};

export class ConversationAccessError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function recordConversationStatusEvents(tx: DatabaseTransaction, context: { organizationId: string; businessId: string }, input: {
  conversationId: string; previousStatus: "OPEN" | "NEEDS_HUMAN" | "CLOSED"; status: "OPEN" | "NEEDS_HUMAN" | "CLOSED";
  revision: number; sourceKind: DomainEventSourceKind; cause?: DomainEventCause; handoverReason?: "assistant" | "workflow" | "agent";
}) {
  if (input.previousStatus === input.status) return;
  await recordDomainEvent(tx, context, {
    eventType: "CONVERSATION_STATUS_CHANGED", sourceType: "Conversation", sourceId: input.conversationId,
    stateChangeId: `status:${input.revision}`, conversationId: input.conversationId, sourceKind: input.sourceKind, cause: input.cause,
    payload: { conversationId: input.conversationId, previousStatus: input.previousStatus, status: input.status, revision: input.revision },
  });
  if (input.status === "NEEDS_HUMAN" && input.previousStatus !== "NEEDS_HUMAN") await recordDomainEvent(tx, context, {
    eventType: "HUMAN_ASSISTANCE_REQUESTED", sourceType: "Conversation", sourceId: input.conversationId,
    stateChangeId: `status:${input.revision}`, conversationId: input.conversationId, sourceKind: input.sourceKind, cause: input.cause,
    payload: { conversationId: input.conversationId, status: "NEEDS_HUMAN", reason: input.handoverReason ?? (input.cause ? "workflow" : "agent") },
  });
}

export async function getConversationDetails(tx: DatabaseTransaction, context: TenantContext, conversationId: string) {
  return tx.conversation.findFirst({
    where: { id: conversationId, businessId: context.businessId, ...agentFilter(context) },
    include: {
      whatsappChannel: { select: { displayName: true, displayPhoneNumber: true, phoneNumberId: true, connectionStatus: true } },
      messages: { where: { businessId: context.businessId }, orderBy: { createdAt: "asc" } },
      notes: { where: { businessId: context.businessId }, orderBy: { createdAt: "asc" }, include: { author: { select: { name: true, email: true } } } },
      assignmentHistory: { where: { businessId: context.businessId }, orderBy: { createdAt: "asc" }, include: { assignedTo: { select: { name: true, email: true } }, assignedBy: { select: { name: true, email: true } } } },
    },
  });
}

export async function createConversationNote(tx: DatabaseTransaction, input: {
  businessId: string; conversationId: string; content: string; idempotencyKey: string; channelId?: string;
  source: "USER" | "AUTOMATION"; authorUserId?: string | null; automationExecutionId?: string; automationNodeId?: string; assignedToUserId?: string;
}) {
  const prior = await tx.conversationNote.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (prior) return { note: prior, duplicate: true };
  const conversation = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: input.businessId, ...(input.channelId ? { whatsappChannelId: input.channelId } : {}), ...(input.assignedToUserId ? { assignedToUserId: input.assignedToUserId } : {}) }, select: { id: true } });
  if (!conversation) throw new ConversationAccessError("Conversation not found.", 404);
  const note = await tx.conversationNote.create({ data: {
    businessId: input.businessId, conversationId: conversation.id, content: input.content,
    source: input.source, idempotencyKey: input.idempotencyKey,
    authorUserId: input.authorUserId ?? null,
    automationExecutionId: input.automationExecutionId, automationNodeId: input.automationNodeId,
  } });
  return { note, duplicate: false };
}

export async function updateConversationState(tx: DatabaseTransaction, context: TenantContext, input: {
  conversationId: string;
  status?: "OPEN" | "NEEDS_HUMAN" | "CLOSED";
  autoReplyPaused?: boolean;
}) {
  const prior = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: context.businessId, ...agentFilter(context) }, select: { id: true, status: true, statusRevision: true } });
  if (!prior) throw new ConversationAccessError("Conversation not found.", 404);
  const status = input.status ?? prior.status;
  const changedStatus = status !== prior.status;
  const result = await tx.conversation.updateMany({
    where: { id: prior.id, businessId: context.businessId, status: prior.status, statusRevision: prior.statusRevision, ...agentFilter(context) },
    data: { status, ...(changedStatus ? { statusRevision: { increment: 1 } } : {}), ...(input.autoReplyPaused !== undefined ? { autoReplyPaused: input.autoReplyPaused } : {}) },
  });
  if (!result.count) throw new ConversationAccessError("Conversation changed while updating. Refresh and try again.", 409);
  const updated = await tx.conversation.findFirstOrThrow({ where: { id: input.conversationId, businessId: context.businessId }, select: { id: true, status: true, statusRevision: true, autoReplyPaused: true } });
  if (changedStatus) await recordConversationStatusEvents(tx, context, { conversationId: updated.id, previousStatus: prior.status, status: updated.status, revision: updated.statusRevision, sourceKind: DomainEventSourceKind.HUMAN, handoverReason: "agent" });
  return updated;
}

export async function assignConversation(tx: DatabaseTransaction, context: TenantContext, conversationId: string, assignedToUserId: string | null) {
  if (assignedToUserId) {
    const assignee = await tx.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: context.organizationId, userId: assignedToUserId } },
      select: { userId: true, role: true },
    });
    if (!assignee || assignee.role !== "AGENT") throw new ConversationAccessError("Assignee must be an Agent in this organization.", 422);
  }
  const prior = await tx.conversation.findFirst({ where: { id: conversationId, businessId: context.businessId }, select: { assignedToUserId: true } });
  if (!prior) throw new ConversationAccessError("Conversation not found.", 404);
  if (prior.assignedToUserId === assignedToUserId) return { id: conversationId, assignedToUserId };
  const updated = await tx.conversation.updateMany({
    where: { id: conversationId, businessId: context.businessId },
    data: { assignedToUserId },
  });
  if (!updated.count) throw new ConversationAccessError("Conversation not found.", 404);
  const assigned = await tx.conversation.findFirstOrThrow({ where: { id: conversationId, businessId: context.businessId }, select: { id: true, assignedToUserId: true } });
  const assignment = await tx.conversationAssignment.create({ data: {
    businessId: context.businessId, conversationId, assignedToUserId, assignedByUserId: context.userId,
    source: "USER", idempotencyKey: `manual-assignment:${randomUUID()}`,
  } });
  await recordDomainEvent(tx, context, { eventType: "CONVERSATION_ASSIGNED", sourceType: "ConversationAssignment", sourceId: assignment.id,
    stateChangeId: assignment.id, conversationId, sourceKind: DomainEventSourceKind.HUMAN,
    payload: { conversationId, assignmentId: assignment.id, assignedToUserId, previousAssigneeUserId: prior.assignedToUserId } });
  if (assignedToUserId) await createDomainEventNotifications(tx, { organizationId: context.organizationId, businessId: context.businessId,
    conversationId, eventKey: `conversation-assigned:${assignment.id}`, type: "CONVERSATION_ASSIGNED", title: "Conversation assigned to you",
    body: "A conversation was assigned to your queue.", href: `/conversations/${conversationId}`, recipientUserIds: [assignedToUserId] });
  await tx.auditLog.create({ data: { businessId: context.businessId, userId: context.userId, action: "conversation.assignment_changed", entityType: "conversation", entityId: conversationId, payload: { assignedToUserId } } });
  return assigned;
}

export async function assignConversationForAutomation(tx: DatabaseTransaction, input: { businessId: string; organizationId: string; channelId?: string; conversationId: string; agentUserId: string; executionId: string; nodeId: string; cause?: DomainEventCause }) {
  const agent = await tx.organizationMember.findUnique({ where: { organizationId_userId: { organizationId: input.organizationId, userId: input.agentUserId } }, select: { userId: true, role: true } });
  if (!agent || agent.role !== "AGENT") throw new ConversationAccessError("Configured assignee is not an eligible team agent.", 422);
  const conversation = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: input.businessId, ...(input.channelId ? { whatsappChannelId: input.channelId } : {}) }, select: { id: true, assignedToUserId: true } });
  if (!conversation) throw new ConversationAccessError("Conversation not found.", 404);
  if (conversation.assignedToUserId === agent.userId) return { id: conversation.id, assignedToUserId: agent.userId, changed: false };
  await tx.conversation.updateMany({ where: { id: conversation.id, businessId: input.businessId, ...(input.channelId ? { whatsappChannelId: input.channelId } : {}) }, data: { assignedToUserId: agent.userId } });
  const assignment = await tx.conversationAssignment.create({ data: { businessId: input.businessId, conversationId: conversation.id, assignedToUserId: agent.userId, source: "AUTOMATION", idempotencyKey: `automation-assignment:${input.executionId}:${input.nodeId}` } });
  await recordDomainEvent(tx, { organizationId: input.organizationId, businessId: input.businessId }, { eventType: "CONVERSATION_ASSIGNED",
    sourceType: "ConversationAssignment", sourceId: assignment.id, stateChangeId: assignment.id, conversationId: conversation.id,
    sourceKind: DomainEventSourceKind.WORKFLOW,
    payload: { conversationId: conversation.id, assignmentId: assignment.id, assignedToUserId: agent.userId, previousAssigneeUserId: conversation.assignedToUserId }, cause: input.cause });
  await createDomainEventNotifications(tx, { organizationId: input.organizationId, businessId: input.businessId, conversationId: conversation.id,
    eventKey: `conversation-assigned:${assignment.id}`, type: "CONVERSATION_ASSIGNED", title: "Conversation assigned to you",
    body: "A conversation was assigned to your queue.", href: `/conversations/${conversation.id}`, recipientUserIds: [agent.userId] });
  return { id: conversation.id, assignedToUserId: agent.userId, changed: true };
}

export async function createManualReply(tx: DatabaseTransaction, context: TenantContext, input: {
  conversationId: string;
  clientRequestId: string;
  content: string;
}) {
  const prior = await tx.message.findFirst({
    where: { clientRequestId: input.clientRequestId, businessId: context.businessId, conversationId: input.conversationId },
  });
  if (prior) return { message: prior, duplicateRequest: true };

  const conversation = await tx.conversation.findFirst({
    where: { id: input.conversationId, businessId: context.businessId, ...agentFilter(context) },
    include: {
      whatsappChannel: { select: { id: true, connectionStatus: true } },
      messages: { where: { businessId: context.businessId, direction: "INBOUND" }, orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!conversation) throw new ConversationAccessError("Conversation not found.", 404);
  if (!conversation.whatsappChannelId || conversation.whatsappChannel?.connectionStatus !== "CONNECTED") {
    throw new ConversationAccessError("This conversation has no connected WhatsApp channel.", 409);
  }
  const lastInbound = conversation.messages[0];
  const inboundAt = lastInbound?.providerTimestamp ?? lastInbound?.createdAt;
  const age = inboundAt ? Date.now() - inboundAt.getTime() : Number.POSITIVE_INFINITY;
  if (!lastInbound || age < 0 || age > 24 * 60 * 60 * 1000) {
    throw new ConversationAccessError("A customer message within the last 24 hours is required for a free-form WhatsApp reply.", 409);
  }

  const message = await tx.message.create({
    data: {
      businessId: context.businessId,
      conversationId: conversation.id,
      whatsappChannelId: conversation.whatsappChannelId,
      clientRequestId: input.clientRequestId,
      direction: "OUTBOUND",
      role: "HUMAN",
      messageType: "text",
      content: input.content,
      deliveryStatus: "PENDING",
    },
  });
  const takeover = await tx.conversation.updateMany({
    where: { id: conversation.id, businessId: context.businessId, ...agentFilter(context) },
    data: { autoReplyPaused: true, lastMessageAt: new Date() },
  });
  if (!takeover.count) throw new ConversationAccessError("Conversation is no longer available to this user.", 404);
  await enqueueOutboundMessage(tx, {
    organizationId: context.organizationId,
    businessId: context.businessId,
    channelId: conversation.whatsappChannelId,
    conversationId: conversation.id,
    messageId: message.id,
    idempotencyKey: `manual:${input.clientRequestId}`,
  });
  return { message, duplicateRequest: false };
}
