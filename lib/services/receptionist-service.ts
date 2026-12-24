import { Prisma } from "@/generated/prisma/client";

import { logger } from "@/lib/logging/logger";
import { generateReceptionistDecision } from "@/lib/ai/receptionist";
import { createAIStorage } from "@/lib/ai/services/ai-storage";
import { withWorkerChannelContext } from "@/lib/database/worker-tenant-context";
import { enqueueOutboundMessage } from "@/lib/queue/outbound-outbox";
import { processInboundAutomation } from "@/lib/automation/engine/workflow-executor";
import { upsertBookingRequest, upsertLeadForConversation } from "@/lib/services/crm-service";
import { upsertContactForConversation } from "@/lib/services/contact-service";
import { createDomainEventNotifications } from "@/lib/services/notification-service";
import { DomainEventSourceKind } from "@/generated/prisma/client";
import { recordConversationStatusEvents } from "@/lib/services/conversation-service";
import type { NormalizedWhatsAppMessage, NormalizedWhatsAppStatusUpdate } from "@/types/api";

const statusRank: Record<string, number> = { PENDING: 0, SENT: 1, DELIVERED: 2, READ: 3 };

function providerStatus(status: string) {
  if (status === "sent") return "SENT" as const;
  if (status === "delivered") return "DELIVERED" as const;
  if (status === "read") return "READ" as const;
  if (status === "failed") return "FAILED" as const;
  return null;
}

export async function applyWhatsAppStatusUpdates(statusUpdates: NormalizedWhatsAppStatusUpdate[]) {
  let updatedCount = 0;
  for (const update of statusUpdates) {
    const target = providerStatus(update.status);
    if (!target) continue;
    const providerTimestamp = update.providerTimestamp ? new Date(update.providerTimestamp) : undefined;
    const applied = await withWorkerChannelContext(update.phoneNumberId, async (tx, context) => {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        let message = await tx.message.findFirst({
          where: { channelMessageId: update.externalMessageId, whatsappChannelId: context.channelId, businessId: context.businessId, direction: "OUTBOUND" },
          select: { id: true, conversationId: true, deliveryStatus: true, metadata: true, channelMessageId: true },
        });
        if (!message && update.recipientPhone) {
          // Queue payloads cross JSON serialization, so providerTimestamp can be an ISO string at runtime.
          const near = providerTimestamp ?? new Date();
          const ambiguous = await tx.outboundMessageJob.findMany({ where: { channelId: context.channelId, businessId: context.businessId, status: "AMBIGUOUS",
            sendStartedAt: { gte: new Date(near.getTime() - 5 * 60_000), lte: new Date(near.getTime() + 5 * 60_000) },
            conversation: { customerPhone: { in: [update.recipientPhone, `+${update.recipientPhone}`] } } }, take: 2,
            select: { id: true, message: { select: { id: true, conversationId: true, deliveryStatus: true, metadata: true, channelMessageId: true } } } });
          if (ambiguous.length === 1 && !ambiguous[0].message.channelMessageId) {
            const job = ambiguous[0];
            const linked = await tx.message.updateMany({ where: { id: job.message.id, businessId: context.businessId, channelMessageId: null, deliveryStatus: "AMBIGUOUS" }, data: { channelMessageId: update.externalMessageId } });
            if (linked.count) message = { ...job.message, channelMessageId: update.externalMessageId };
          }
        }
        if (!message || message.deliveryStatus === "FAILED" || message.deliveryStatus === "READ") break;
        if (target !== "FAILED" && (statusRank[target] ?? -1) <= (statusRank[message.deliveryStatus] ?? -1)) break;
        if (target === "FAILED" && (statusRank[message.deliveryStatus] ?? -1) >= statusRank.DELIVERED) break;
        const metadata = message.metadata && typeof message.metadata === "object" && !Array.isArray(message.metadata) ? message.metadata as Record<string, unknown> : {};
        const deliveryEvents = Array.isArray(metadata.deliveryEvents) ? metadata.deliveryEvents.filter((event) => event && typeof event === "object") : [];
        const timestamp = providerTimestamp?.toISOString() ?? new Date().toISOString();
        const changed = await tx.message.updateMany({
          where: { id: message.id, businessId: context.businessId, whatsappChannelId: context.channelId, deliveryStatus: message.deliveryStatus, channelMessageId: update.externalMessageId },
          data: { deliveryStatus: target, providerTimestamp,
            metadata: { ...metadata, ...(update.errorCode ? { providerErrorCode: update.errorCode } : {}), deliveryEvents: [...deliveryEvents, { status: target, receivedAt: new Date().toISOString(), providerTimestamp: timestamp, reconciled: true }].slice(-10) } as Prisma.InputJsonValue },
        });
        if (changed.count) {
          await tx.outboundMessageJob.updateMany({ where: { messageId: message.id, businessId: context.businessId, channelId: context.channelId, status: "AMBIGUOUS" }, data: {
            status: target === "FAILED" ? "FAILED" : "SENT", lockedAt: null, sentAt: target === "FAILED" ? null : providerTimestamp ?? new Date(),
            lastErrorCode: target === "FAILED" ? `provider_status_failed${update.errorCode ? `_${update.errorCode}` : ""}` : null,
          } });
          return true;
        }
      }
      return false;
    });
    if (applied) updatedCount += 1;
  }
  return updatedCount;
}

export async function processInboundWhatsAppMessage(message: NormalizedWhatsAppMessage): Promise<"processed" | "ignored" | "duplicate"> {
  const bootstrap = await withWorkerChannelContext(message.phoneNumberId, async (tx, context) => {
    const channel = await tx.whatsAppChannel.findUnique({ where: { id: context.channelId }, select: { connectionStatus: true } });
    if (!channel || channel.connectionStatus !== "CONNECTED") return null;
    const business = await tx.business.findFirst({
      where: { id: context.businessId, organizationId: context.organizationId },
      include: { botSetting: true, faqs: { where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] } },
    });
    return business ? { context, business } : null;
  });
  if (!bootstrap) {
    logger.warn({ phoneNumberId: message.phoneNumberId }, "Ignoring inbound WhatsApp message for an unknown or disconnected channel.");
    return "ignored";
  }
  const { business } = bootstrap;
  let persisted: { id: string; autoReplyPaused: boolean } | null;
  try {
    persisted = await withWorkerChannelContext(message.phoneNumberId, async (tx, context) => {
      const contact = await upsertContactForConversation(tx, context, { phone: message.customerPhone, name: message.customerName, sourceKind: DomainEventSourceKind.EXTERNAL });
      const conversation = await tx.conversation.upsert({
        where: { businessId_whatsappChannelId_customerPhone: { businessId: context.businessId, whatsappChannelId: context.channelId, customerPhone: message.customerPhone } },
        update: { customerName: message.customerName ?? undefined, contactId: contact.id, lastMessageAt: new Date() },
        create: { businessId: context.businessId, whatsappChannelId: context.channelId, customerPhone: message.customerPhone, customerName: message.customerName ?? null, contactId: contact.id, lastMessageAt: message.providerTimestamp ?? new Date() },
      });
      await tx.message.create({ data: {
        businessId: context.businessId, conversationId: conversation.id, whatsappChannelId: context.channelId,
        channelMessageId: message.externalMessageId, direction: "INBOUND", role: "CUSTOMER", messageType: message.messageType,
        content: message.text, deliveryStatus: "RECEIVED", providerTimestamp: message.providerTimestamp,
      } });
      return { id: conversation.id, autoReplyPaused: conversation.autoReplyPaused };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      logger.info({ phoneNumberId: message.phoneNumberId }, "Skipping duplicate inbound WhatsApp message.");
      return "duplicate";
    }
    throw error;
  }
  if (!persisted) return "ignored";

  // Non-text inbound (voice note/photo/location/...): acknowledge the customer
  // and hand over to a human instead of silently dropping it or feeding a
  // placeholder to the AI.
  const mediaKind = message.mediaKind;
  if (mediaKind) {
    const ackEnabled = business.botSetting?.autoReplyEnabled !== false && !persisted.autoReplyPaused;
    await withWorkerChannelContext(message.phoneNumberId, async (tx, context) => {
      const current = await tx.conversation.findFirst({
        where: { id: persisted!.id, businessId: context.businessId, whatsappChannelId: context.channelId },
        select: { status: true, statusRevision: true },
      });
      if (!current) return;
      await createDomainEventNotifications(tx, { organizationId: context.organizationId, businessId: context.businessId,
        conversationId: persisted!.id, eventKey: `media-handover:${message.externalMessageId}`, type: "HUMAN_SUPPORT_REQUESTED",
        title: "Customer sent a non-text message", body: `A ${mediaKind.replace(/_/g, " ")} needs a human reply.`, href: `/conversations/${persisted!.id}` });
      if (ackEnabled && message.ackText) {
        const outbound = await tx.message.create({ data: {
          businessId: context.businessId, conversationId: persisted!.id, whatsappChannelId: context.channelId,
          direction: "OUTBOUND", role: "ASSISTANT", messageType: "text", content: message.ackText, deliveryStatus: "PENDING",
          metadata: { kind: "media_ack", mediaKind, sourceInboundMessageId: message.externalMessageId } as Prisma.InputJsonValue,
        } });
        await enqueueOutboundMessage(tx, { organizationId: context.organizationId, businessId: context.businessId, channelId: context.channelId, conversationId: persisted!.id, messageId: outbound.id, idempotencyKey: `media-ack:${context.channelId}:${message.externalMessageId}` });
      }
      const changedStatus = current.status !== "NEEDS_HUMAN";
      const stateUpdate = await tx.conversation.updateMany({
        where: { id: persisted!.id, businessId: context.businessId, whatsappChannelId: context.channelId, status: current.status, statusRevision: current.statusRevision },
        data: { status: "NEEDS_HUMAN", ...(changedStatus ? { statusRevision: { increment: 1 } } : {}), unansweredCount: { increment: 1 }, lastMessageAt: new Date() },
      });
      if (changedStatus && stateUpdate.count) {
        const updatedStatus = await tx.conversation.findFirstOrThrow({ where: { id: persisted!.id, businessId: context.businessId }, select: { statusRevision: true } });
        await recordConversationStatusEvents(tx, context, { conversationId: persisted!.id, previousStatus: current.status, status: "NEEDS_HUMAN",
          revision: updatedStatus.statusRevision, sourceKind: DomainEventSourceKind.EXTERNAL, handoverReason: "assistant" });
      }
    });
    return "processed";
  }

  if (business.botSetting?.autoReplyEnabled === false || persisted.autoReplyPaused) return "processed";

  // The builder augments the existing inbound worker path. A matched workflow owns this event;
  // it must not also fall through to the legacy assistant and send a conflicting reply.
  const automation = await processInboundAutomation({ phoneNumberId: message.phoneNumberId, conversationId: persisted.id, message });
  if (automation.retryable || automation.status === "RUNNING") throw new Error("automation_execution_retryable");
  if (automation.matched) return "processed";

  const recentMessages = await withWorkerChannelContext(message.phoneNumberId, (tx, context) => tx.message.findMany({
    where: { conversationId: persisted!.id, businessId: context.businessId }, orderBy: { createdAt: "desc" }, take: 24,
  }));
  if (!recentMessages) return "ignored";
  const expected = { organizationId: bootstrap.context.organizationId, businessId: bootstrap.context.businessId };
  const aiStorage = createAIStorage(async (operation) => {
    const result = await withWorkerChannelContext(message.phoneNumberId, operation);
    if (result === null) throw new Error("Trusted WhatsApp channel context could not be revalidated.");
    return result;
  }, expected);
  const decision = await generateReceptionistDecision({
    businessId: business.id, organizationId: business.organizationId, businessName: business.name, businessCategory: business.category,
    customerName: message.customerName, customerPhone: message.customerPhone, customerMessage: message.text,
    openingHours: business.botSetting?.openingHours, location: business.location, servicesOffered: business.botSetting?.servicesOffered,
    pricingNotes: business.botSetting?.pricingNotes, businessDescription: business.botSetting?.businessDescription,
    responseLanguage: business.botSetting?.responseLanguage, responseStyle: business.botSetting?.responseStyle,
    customInstructions: business.botSetting?.customInstructions, greetingMessage: business.botSetting?.greetingMessage,
    fallbackMessage: business.botSetting?.fallbackMessage, maxResponseLength: business.botSetting?.maxResponseLength,
    leadCaptureEnabled: business.botSetting?.leadCaptureEnabled, bookingCaptureEnabled: business.botSetting?.bookingCaptureEnabled,
    toneOfVoice: business.botSetting?.toneOfVoice,
    escalationMessage: business.botSetting?.escalationMessage ?? "Thanks for your message. A team member will reply shortly.",
    source: "WHATSAPP", recentMessages: [...recentMessages].reverse().slice(0, -1).map((item) => ({ role: item.role === "CUSTOMER" ? "customer" as const : "assistant" as const, content: item.content })), // latest 12, chronological, current message excluded
  }, aiStorage);

  const completed = await withWorkerChannelContext(message.phoneNumberId, async (tx, context) => {
    const current = await tx.conversation.findFirst({
      where: { id: persisted!.id, businessId: context.businessId, whatsappChannelId: context.channelId },
      select: { autoReplyPaused: true, status: true, statusRevision: true, messages: { where: { businessId: context.businessId, direction: "INBOUND" }, orderBy: { createdAt: "desc" }, take: 1, select: { channelMessageId: true } } },
    });
    if (current?.autoReplyPaused || current?.messages[0]?.channelMessageId !== message.externalMessageId) return false;
    if (decision.leadData && business.botSetting?.leadCaptureEnabled !== false) await upsertLeadForConversation(tx, context, { conversationId: persisted!.id, customerPhone: message.customerPhone, leadData: decision.leadData, sourceKind: DomainEventSourceKind.EXTERNAL });
    if (decision.bookingData && business.botSetting?.bookingCaptureEnabled !== false) await upsertBookingRequest(tx, context, { conversationId: persisted!.id, customerPhone: message.customerPhone, bookingData: decision.bookingData, sourceKind: DomainEventSourceKind.EXTERNAL });
    if (decision.needsHumanFollowUp) await createDomainEventNotifications(tx, { organizationId: context.organizationId, businessId: context.businessId,
      conversationId: persisted!.id, eventKey: `human-assistance:${message.externalMessageId}`, type: "HUMAN_SUPPORT_REQUESTED",
      title: "Human assistance requested", body: "The assistant routed a customer conversation to your team.", href: `/conversations/${persisted!.id}` });
    const reply = decision.replyText.trim();
    if (reply) {
      const outbound = await tx.message.create({ data: {
        businessId: context.businessId, conversationId: persisted!.id, whatsappChannelId: context.channelId,
        direction: "OUTBOUND", role: "ASSISTANT", messageType: "text", content: reply, deliveryStatus: "PENDING",
        metadata: { confidence: decision.confidence, reason: decision.reason, intent: decision.intent, provider: decision.provider, model: decision.model, sourceChunkIds: decision.sourceChunkIds, fallbackReason: decision.fallbackReason, sourceInboundMessageId: message.externalMessageId } as Prisma.InputJsonValue,
      } });
      await enqueueOutboundMessage(tx, { organizationId: context.organizationId, businessId: context.businessId, channelId: context.channelId, conversationId: persisted!.id, messageId: outbound.id, idempotencyKey: `ai:${context.channelId}:${message.externalMessageId}` });
    }
    const targetStatus = decision.needsHumanFollowUp ? "NEEDS_HUMAN" : "OPEN";
    const changedStatus = targetStatus !== current!.status;
    const stateUpdate = await tx.conversation.updateMany({
      where: { id: persisted!.id, businessId: context.businessId, whatsappChannelId: context.channelId, status: current!.status, statusRevision: current!.statusRevision },
      data: { status: targetStatus, ...(changedStatus ? { statusRevision: { increment: 1 } } : {}), unansweredCount: decision.needsHumanFollowUp ? { increment: 1 } : 0, lastMessageAt: new Date() },
    });
    if (changedStatus && stateUpdate.count) {
      const updatedStatus = await tx.conversation.findFirstOrThrow({ where: { id: persisted!.id, businessId: context.businessId }, select: { statusRevision: true } });
      await recordConversationStatusEvents(tx, context, { conversationId: persisted!.id, previousStatus: current!.status, status: targetStatus,
        revision: updatedStatus.statusRevision, sourceKind: DomainEventSourceKind.EXTERNAL, handoverReason: "assistant" });
    }
    return true;
  });
  return completed ? "processed" : "processed";
}
