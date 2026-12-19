import type { DatabaseTransaction } from "@/lib/database/client";
import type { WorkerTenantContext, TenantContext } from "@/lib/database/tenant-authorization";

export async function createDomainEventNotifications(tx: DatabaseTransaction, input: {
  organizationId: string; businessId: string; conversationId?: string | null; eventKey: string;
  type: "NEW_LEAD" | "NEW_BOOKING_REQUEST" | "HUMAN_SUPPORT_REQUESTED" | "CONVERSATION_ASSIGNED" | "APPOINTMENT_PENDING_CONFIRMATION" | "WORKFLOW_FAILED" | "WORKFLOW_ALERT";
  title: string; body: string; href: string; recipientUserIds?: string[]; automationExecutionId?: string;
}) {
  const members = input.recipientUserIds?.length
    ? await tx.organizationMember.findMany({ where: { organizationId: input.organizationId, userId: { in: input.recipientUserIds } }, select: { userId: true } })
    : await tx.organizationMember.findMany({ where: { organizationId: input.organizationId, role: { in: ["OWNER", "ADMIN"] } }, select: { userId: true } });
  const result = await tx.businessNotification.createMany({
    data: members.map(({ userId }) => ({ organizationId: input.organizationId, businessId: input.businessId,
      recipientUserId: userId, conversationId: input.conversationId ?? null, type: input.type, title: input.title,
      body: input.body, href: input.href, idempotencyKey: `domain:${input.eventKey}:${userId}`, ...(input.automationExecutionId ? { automationExecutionId: input.automationExecutionId } : {}) })),
    skipDuplicates: true,
  });
  return { recipients: members.length, created: result.count };
}

export async function createWorkflowNotifications(tx: DatabaseTransaction, context: WorkerTenantContext, input: {
  conversationId: string; executionId: string; nodeId: string; title: string; body: string;
  audience: "OWNERS_ADMINS" | "ALL_MEMBERS";
}) {
  const conversation = await tx.conversation.findFirst({
    where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId },
    select: { id: true },
  });
  if (!conversation) throw new Error("conversation_not_available");
  const members = await tx.organizationMember.findMany({
    where: { organizationId: context.organizationId, ...(input.audience === "OWNERS_ADMINS" ? { role: { in: ["OWNER", "ADMIN"] } } : {}) },
    select: { userId: true },
  });
  const result = await tx.businessNotification.createMany({
    data: members.map(({ userId }) => ({
      organizationId: context.organizationId, businessId: context.businessId, recipientUserId: userId,
      conversationId: conversation.id, type: "WORKFLOW_ALERT" as const,
      title: input.title, body: input.body, href: `/conversations/${conversation.id}`,
      idempotencyKey: `workflow-notification:${input.executionId}:${input.nodeId}:${userId}`,
      automationExecutionId: input.executionId, automationNodeId: input.nodeId,
    })),
    skipDuplicates: true,
  });
  return { recipients: members.length, created: result.count };
}

export async function listBusinessNotifications(tx: DatabaseTransaction, context: TenantContext, limit = 100) {
  const where = { organizationId: context.organizationId, businessId: context.businessId, recipientUserId: context.userId };
  const [items, unreadCount] = await Promise.all([
    tx.businessNotification.findMany({ where, orderBy: { createdAt: "desc" }, take: Math.max(1, Math.min(100, limit)) }),
    tx.businessNotification.count({ where: { ...where, readAt: null } }),
  ]);
  return { items, unreadCount };
}

export async function markBusinessNotificationsRead(tx: DatabaseTransaction, context: TenantContext, input: { ids?: string[]; all?: boolean }) {
  const where = {
    organizationId: context.organizationId, businessId: context.businessId, recipientUserId: context.userId,
    readAt: null,
    ...(input.all ? {} : { id: { in: input.ids ?? [] } }),
  };
  if (!input.all && !input.ids?.length) return { count: 0 };
  const result = await tx.businessNotification.updateMany({ where, data: { readAt: new Date() } });
  return { count: result.count };
}
