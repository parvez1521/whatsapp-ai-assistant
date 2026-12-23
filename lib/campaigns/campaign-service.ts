import { Prisma } from "@/generated/prisma/client";
import type { DatabaseTransaction } from "@/lib/database/client";
import { enqueueOutboundMessage } from "@/lib/queue/outbound-outbox";
import {
  campaignIdempotencyKey,
  filterOptedInAudience,
  resolveParamMapping,
  shouldAutoPause,
  staggeredSendAt,
  summarizeCampaign,
  type CampaignCounts,
} from "@/lib/campaigns/campaign-logic";

export class CampaignError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

type Scope = { organizationId: string; businessId: string };

async function loadAudience(tx: DatabaseTransaction, context: Scope, audience: string, tagId?: string | null) {
  const contacts = await tx.contact.findMany({
    where: {
      businessId: context.businessId,
      ...(audience === "TAG" && tagId
        ? { tagAssignments: { some: { businessId: context.businessId, tagId } } }
        : {}),
    },
    select: { id: true, name: true, phone: true },
    orderBy: { createdAt: "asc" },
    take: 5000,
  });
  const optInRows = await tx.whatsAppOptIn.findMany({
    where: { businessId: context.businessId, phone: { in: contacts.map((c) => c.phone) } },
    select: { phone: true, optedOutAt: true },
  });
  const optIns = new Map(optInRows.map((row) => [row.phone, { optedOut: Boolean(row.optedOutAt) }]));
  return filterOptedInAudience(contacts, optIns);
}

export async function previewCampaignAudience(
  tx: DatabaseTransaction,
  context: Scope,
  input: { audience: string; tagId?: string | null },
) {
  const { eligible, skipped } = await loadAudience(tx, context, input.audience, input.tagId);
  return {
    eligibleCount: eligible.length,
    skippedCount: skipped.length,
    skippedReasons: skipped.reduce<Record<string, number>>((acc, item) => {
      acc[item.reason] = (acc[item.reason] ?? 0) + 1;
      return acc;
    }, {}),
  };
}

export async function createCampaign(
  tx: DatabaseTransaction,
  context: Scope,
  input: {
    name: string; channelId: string; templateId: string;
    audience: "ALL_OPTED_IN" | "TAG"; tagId?: string | null;
    paramMapping: string[]; scheduledAt?: Date | null;
  },
) {
  const template = await tx.whatsAppTemplate.findFirst({
    where: { id: input.templateId, businessId: context.businessId, channelId: input.channelId },
    select: { id: true, status: true },
  });
  if (!template) throw new CampaignError("Template not found on this channel.", 404);
  if (template.status !== "APPROVED") throw new CampaignError("Only APPROVED templates can be broadcast.", 422);
  if (input.audience === "TAG" && !input.tagId) throw new CampaignError("Select a tag for the audience.", 422);
  return tx.broadcastCampaign.create({
    data: {
      organizationId: context.organizationId,
      businessId: context.businessId,
      channelId: input.channelId,
      templateId: input.templateId,
      name: input.name,
      audience: input.audience,
      tagId: input.audience === "TAG" ? input.tagId : null,
      paramMapping: input.paramMapping as Prisma.InputJsonValue,
      status: input.scheduledAt ? "SCHEDULED" : "DRAFT",
      scheduledAt: input.scheduledAt ?? null,
    },
  });
}

/**
 * Launch (or schedule) a campaign: snapshot opted-in recipients, create a
 * conversation + template message + staggered outbox job per recipient.
 * Idempotent per campaign+phone — launching twice never double-sends.
 */
export async function launchCampaign(tx: DatabaseTransaction, context: Scope, campaignId: string, now = new Date()) {
  const campaign = await tx.broadcastCampaign.findFirst({ where: { id: campaignId, businessId: context.businessId } });
  if (!campaign) throw new CampaignError("Campaign not found.", 404);
  if (!["DRAFT", "SCHEDULED"].includes(campaign.status)) {
    throw new CampaignError(`Campaign is ${campaign.status}; it cannot be launched again.`, 409);
  }
  const [template, business] = await Promise.all([
    tx.whatsAppTemplate.findFirst({
      where: { id: campaign.templateId, businessId: context.businessId, channelId: campaign.channelId },
      select: { id: true, name: true, language: true, status: true },
    }),
    tx.business.findUnique({ where: { id: context.businessId }, select: { name: true } }),
  ]);
  if (!template || template.status !== "APPROVED") throw new CampaignError("Template is no longer APPROVED.", 422);

  const { eligible, skipped } = await loadAudience(tx, context, campaign.audience, campaign.tagId);
  const mapping = Array.isArray(campaign.paramMapping) ? (campaign.paramMapping as string[]) : [];
  const startAt = campaign.scheduledAt && campaign.scheduledAt > now ? campaign.scheduledAt : now;

  let queued = 0;
  for (const item of skipped) {
    await tx.broadcastRecipient.createMany({
      data: {
        organizationId: context.organizationId, businessId: context.businessId, campaignId: campaign.id,
        contactId: item.contact.id, phone: item.contact.phone, status: "SKIPPED", skipReason: item.reason,
      },
      skipDuplicates: true,
    });
  }
  for (let index = 0; index < eligible.length; index += 1) {
    const contact = eligible[index];
    const recipient = await tx.broadcastRecipient.createMany({
      data: {
        organizationId: context.organizationId, businessId: context.businessId, campaignId: campaign.id,
        contactId: contact.id, phone: contact.phone, status: "QUEUED",
      },
      skipDuplicates: true,
    });
    if (!recipient.count) continue;
    const conversation = await tx.conversation.upsert({
      where: { businessId_whatsappChannelId_customerPhone: { businessId: context.businessId, whatsappChannelId: campaign.channelId, customerPhone: contact.phone } },
      update: { contactId: contact.id },
      create: { businessId: context.businessId, whatsappChannelId: campaign.channelId, customerPhone: contact.phone, customerName: contact.name, contactId: contact.id },
    });
    const message = await tx.message.create({
      data: {
        businessId: context.businessId, conversationId: conversation.id, whatsappChannelId: campaign.channelId,
        direction: "OUTBOUND", role: "SYSTEM", messageType: "template",
        content: `Broadcast: ${campaign.name} (${template.name})`, deliveryStatus: "PENDING",
        metadata: { kind: "broadcast", campaignId: campaign.id, templateName: template.name } as Prisma.InputJsonValue,
      },
    });
    await tx.broadcastRecipient.updateMany({
      where: { campaignId: campaign.id, businessId: context.businessId, phone: contact.phone },
      data: { messageId: message.id },
    });
    await enqueueOutboundMessage(tx, {
      organizationId: context.organizationId, businessId: context.businessId, channelId: campaign.channelId,
      conversationId: conversation.id, messageId: message.id,
      idempotencyKey: campaignIdempotencyKey(campaign.id, contact.phone),
      payload: {
        kind: "template", templateId: template.id, templateName: template.name, language: template.language,
        params: { body: resolveParamMapping(mapping, contact, business?.name ?? "") },
      },
      availableAt: staggeredSendAt(startAt, index),
    });
    queued += 1;
  }

  await tx.broadcastCampaign.update({
    where: { id: campaign.id },
    data: {
      status: startAt > now ? "SCHEDULED" : "SENDING",
      startedAt: now,
    },
  });
  return { queued, skipped: skipped.length, scheduledAt: startAt };
}

async function campaignJobs(tx: DatabaseTransaction, context: Scope, campaignId: string) {
  return tx.outboundMessageJob.findMany({
    where: { businessId: context.businessId, status: "QUEUED", idempotencyKey: { startsWith: `broadcast:${campaignId}:` } },
    select: { id: true, messageId: true, availableAt: true },
  });
}

export async function pauseCampaign(tx: DatabaseTransaction, context: Scope, campaignId: string, now = new Date(), reason?: string) {
  const campaign = await tx.broadcastCampaign.findFirst({ where: { id: campaignId, businessId: context.businessId } });
  if (!campaign) throw new CampaignError("Campaign not found.", 404);
  if (!["SENDING", "SCHEDULED"].includes(campaign.status)) throw new CampaignError(`Campaign is ${campaign.status}; cannot pause.`, 409);
  const jobs = await campaignJobs(tx, context, campaignId);
  // Push queued jobs a year out; resume shifts them back by the pause length.
  for (const job of jobs) {
    await tx.outboundMessageJob.update({
      where: { id: job.id },
      data: { availableAt: new Date(job.availableAt.getTime() + 365 * 86_400_000) },
    });
  }
  await tx.broadcastCampaign.update({
    where: { id: campaign.id },
    data: { status: "PAUSED", pausedAt: now, ...(reason ? { autoPausedReason: reason } : {}) },
  });
  return { pausedJobs: jobs.length };
}

export async function resumeCampaign(tx: DatabaseTransaction, context: Scope, campaignId: string, now = new Date()) {
  const campaign = await tx.broadcastCampaign.findFirst({ where: { id: campaignId, businessId: context.businessId } });
  if (!campaign) throw new CampaignError("Campaign not found.", 404);
  if (campaign.status !== "PAUSED" || !campaign.pausedAt) throw new CampaignError("Campaign is not paused.", 409);
  const shiftMs = 365 * 86_400_000 + (now.getTime() - campaign.pausedAt.getTime());
  const jobs = await campaignJobs(tx, context, campaignId);
  for (const job of jobs) {
    const availableAt = new Date(job.availableAt.getTime() - shiftMs);
    await tx.outboundMessageJob.update({
      where: { id: job.id },
      data: { availableAt: availableAt < now ? now : availableAt },
    });
  }
  await tx.broadcastCampaign.update({
    where: { id: campaign.id },
    data: { status: "SENDING", pausedAt: null, autoPausedReason: null },
  });
  return { resumedJobs: jobs.length };
}

export async function cancelCampaign(tx: DatabaseTransaction, context: Scope, campaignId: string) {
  const campaign = await tx.broadcastCampaign.findFirst({ where: { id: campaignId, businessId: context.businessId } });
  if (!campaign) throw new CampaignError("Campaign not found.", 404);
  if (["COMPLETED", "CANCELLED"].includes(campaign.status)) throw new CampaignError(`Campaign is already ${campaign.status}.`, 409);
  const jobs = await campaignJobs(tx, context, campaignId);
  if (jobs.length) {
    await tx.outboundMessageJob.updateMany({
      where: { id: { in: jobs.map((j) => j.id) }, businessId: context.businessId, status: "QUEUED" },
      data: { status: "CANCELLED", lastErrorCode: "campaign_cancelled" },
    });
    await tx.message.updateMany({
      where: { id: { in: jobs.map((j) => j.messageId) }, businessId: context.businessId, deliveryStatus: "PENDING" },
      data: { deliveryStatus: "CANCELLED" },
    });
  }
  await tx.broadcastRecipient.updateMany({
    where: { campaignId, businessId: context.businessId, status: "QUEUED" },
    data: { status: "CANCELLED" },
  });
  await tx.broadcastCampaign.update({
    where: { id: campaign.id },
    data: { status: "CANCELLED", completedAt: new Date() },
  });
  return { cancelledJobs: jobs.length };
}

export async function getCampaignReport(tx: DatabaseTransaction, context: Scope, campaignId: string) {
  const campaign = await tx.broadcastCampaign.findFirst({ where: { id: campaignId, businessId: context.businessId } });
  if (!campaign) throw new CampaignError("Campaign not found.", 404);
  const recipients = await tx.broadcastRecipient.findMany({
    where: { campaignId, businessId: context.businessId },
    select: { id: true, phone: true, status: true, skipReason: true, messageId: true },
    orderBy: { createdAt: "asc" },
    take: 5000,
  });
  const messageIds = recipients.map((r) => r.messageId).filter((id): id is string => Boolean(id));
  const messages = messageIds.length
    ? await tx.message.findMany({
        where: { id: { in: messageIds }, businessId: context.businessId },
        select: { id: true, deliveryStatus: true, conversationId: true, createdAt: true },
      })
    : [];
  const messageById = new Map(messages.map((m) => [m.id, m]));
  let replies = 0;
  if (messages.length) {
    const conversationIds = [...new Set(messages.map((m) => m.conversationId))];
    const earliest = messages.reduce((min, m) => (m.createdAt < min ? m.createdAt : min), messages[0].createdAt);
    replies = await tx.message.count({
      where: { businessId: context.businessId, direction: "INBOUND", conversationId: { in: conversationIds }, createdAt: { gt: earliest } },
    });
  }
  const counts: CampaignCounts = summarizeCampaign(
    recipients.map((r) => ({ status: r.status, messageStatus: r.messageId ? messageById.get(r.messageId)?.deliveryStatus : null })),
    replies,
  );
  // Reflect completion once nothing is queued any more.
  if (campaign.status === "SENDING" && counts.total > 0 && counts.queued === 0) {
    await tx.broadcastCampaign.update({
      where: { id: campaign.id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    campaign.status = "COMPLETED";
  }
  return { campaign, counts, recipients: recipients.slice(0, 200) };
}

/** Worker hook: pause a campaign whose failure rate spikes (quality guard). */
export async function maybeAutoPauseCampaign(tx: DatabaseTransaction, context: Scope, campaignId: string) {
  const campaign = await tx.broadcastCampaign.findFirst({
    where: { id: campaignId, businessId: context.businessId },
    select: { id: true, status: true },
  });
  if (!campaign || campaign.status !== "SENDING") return false;
  const recipients = await tx.broadcastRecipient.findMany({
    where: { campaignId, businessId: context.businessId },
    select: { status: true, messageId: true },
    take: 5000,
  });
  const messageIds = recipients.map((r) => r.messageId).filter((id): id is string => Boolean(id));
  const messages = messageIds.length
    ? await tx.message.findMany({ where: { id: { in: messageIds }, businessId: context.businessId }, select: { id: true, deliveryStatus: true } })
    : [];
  const byId = new Map(messages.map((m) => [m.id, m.deliveryStatus]));
  const counts = summarizeCampaign(recipients.map((r) => ({ status: r.status, messageStatus: r.messageId ? byId.get(r.messageId) : null })));
  if (!shouldAutoPause(counts)) return false;
  await pauseCampaign(tx, context, campaignId, new Date(), `Auto-paused: ${counts.failed} failures out of ${counts.sent + counts.failed} attempts.`);
  return true;
}
