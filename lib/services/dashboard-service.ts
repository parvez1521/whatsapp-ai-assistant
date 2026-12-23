import type { BookingRequestListItem, ConversationListItem, DashboardSummary, LeadListItem } from "@/types/domain";
import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantContext } from "@/lib/database/tenant-authorization";
import { aiResolvedPercent, bucketDailySeries } from "@/lib/services/dashboard-trends";

export async function getDashboardSummary(tx: DatabaseTransaction, context: TenantContext): Promise<DashboardSummary> {
  const businessId = context.businessId;
  const [totalConversations, leadsCaptured, bookingRequests, unansweredMessages] = await Promise.all([
    tx.conversation.count({
      where: { businessId },
    }),
    tx.lead.count({
      where: { businessId },
    }),
    tx.bookingRequest.count({
      where: { businessId },
    }),
    tx.conversation.count({
      where: {
        businessId,
        OR: [{ status: "NEEDS_HUMAN" }, { unansweredCount: { gt: 0 } }],
      },
    }),
  ]);

  const now = new Date();
  const since30d = new Date(now.getTime() - 30 * 86_400_000);
  const [conversationDates, leadDates, bookingDates, aiRepliedRows, handedOver] = await Promise.all([
    tx.conversation.findMany({ where: { businessId, createdAt: { gte: since30d } }, select: { createdAt: true }, take: 10000 }),
    tx.lead.findMany({ where: { businessId, createdAt: { gte: since30d } }, select: { createdAt: true }, take: 10000 }),
    tx.bookingRequest.findMany({ where: { businessId, createdAt: { gte: since30d } }, select: { createdAt: true }, take: 10000 }),
    tx.message.findMany({
      where: { businessId, direction: "OUTBOUND", role: "ASSISTANT", createdAt: { gte: since30d } },
      select: { conversationId: true }, distinct: ["conversationId"], take: 10000,
    }),
    tx.conversation.count({ where: { businessId, status: "NEEDS_HUMAN", createdAt: { gte: since30d } } }),
  ]);
  const series = {
    conversations: conversationDates.map((r) => r.createdAt),
    leads: leadDates.map((r) => r.createdAt),
    bookings: bookingDates.map((r) => r.createdAt),
  };

  return {
    totalConversations,
    leadsCaptured,
    bookingRequests,
    unansweredMessages,
    trends7d: bucketDailySeries(series, 7, now),
    trends30d: bucketDailySeries(series, 30, now),
    aiResolvedPercent30d: aiResolvedPercent({ aiReplied: aiRepliedRows.length, handedOver }),
  };
}

export async function listConversations(
  tx: DatabaseTransaction,
  context: TenantContext,
  take = 12,
  assignedToUserId?: string,
  tagId?: string,
): Promise<ConversationListItem[]> {
  const conversations = await tx.conversation.findMany({
    where: { businessId: context.businessId, ...(assignedToUserId ? { assignedToUserId } : {}), ...(tagId ? { contact: { is: { tagAssignments: { some: { businessId: context.businessId, tagId } } } } } : {}) },
    orderBy: { lastMessageAt: "desc" },
    take,
    include: {
      whatsappChannel: { select: { displayPhoneNumber: true, phoneNumberId: true } },
      contact: { select: { tagAssignments: { where: { businessId: context.businessId }, select: { tag: { select: { id: true, name: true, color: true } } } } } },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  return conversations.map((conversation) => ({
    id: conversation.id,
    customerName: conversation.customerName,
    customerPhone: conversation.customerPhone,
    assignedToUserId: conversation.assignedToUserId,
    status: conversation.status,
    unansweredCount: conversation.unansweredCount,
    lastMessageAt: conversation.lastMessageAt,
    lastMessagePreview: conversation.messages[0]?.content ?? "No messages yet.",
    channelPhoneNumber: conversation.whatsappChannel?.displayPhoneNumber ?? conversation.whatsappChannel?.phoneNumberId ?? null,
    tags: conversation.contact?.tagAssignments.map((assignment) => assignment.tag) ?? [],
  }));
}

export async function listLeads(tx: DatabaseTransaction, context: TenantContext, take = 25): Promise<LeadListItem[]> {
  return tx.lead.findMany({
    where: { businessId: context.businessId },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      name: true,
      phone: true,
      serviceNeeded: true,
      status: true,
      notes: true,
      createdAt: true,
    },
  });
}

export async function listBookingRequests(
  tx: DatabaseTransaction,
  context: TenantContext,
  take = 25,
): Promise<BookingRequestListItem[]> {
  return tx.bookingRequest.findMany({
    where: { businessId: context.businessId },
    orderBy: { createdAt: "desc" },
    take,
    select: {
      id: true,
      name: true,
      phone: true,
      serviceRequested: true,
      preferredDateText: true,
      preferredTimeText: true,
      requestedSlotStartAt: true,
      requestedSlotEndAt: true,
      status: true,
      notes: true,
      createdAt: true,
    },
  });
}
