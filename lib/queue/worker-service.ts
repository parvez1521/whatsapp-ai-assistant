import { Prisma, WebhookEventStatus, OutboundMessageJobStatus } from "@/generated/prisma/client";
import { workerPrisma as prisma } from "@/lib/database/worker-db";
import { decryptQueuePayload } from "@/lib/queue/payload-crypto";
import { JOB_LEASE_MS, MAX_JOB_ATTEMPTS, isRetryableProviderError, retryDelayMs } from "@/lib/queue/retry-policy";
import { applyWhatsAppStatusUpdates, processInboundWhatsAppMessage } from "@/lib/services/receptionist-service";
import { processInboundAutomation } from "@/lib/automation/engine/workflow-executor";
import { getWorkerChannelCredential, sendWhatsAppTemplateMessageWithCredential, sendWhatsAppTextMessageWithCredential } from "@/lib/whatsapp/channel-service";
import { checkTemplateSendEligibility } from "@/lib/whatsapp/template-eligibility";
import { TemplateParameterError, validateAndBuildTemplateComponents } from "@/lib/whatsapp/template-validator";
import type { OutboundTemplatePayload } from "@/lib/queue/outbound-outbox";
import { maybeAutoPauseCampaign } from "@/lib/campaigns/campaign-service";
import { withWorkerOutboundContext, withWorkerChannelContext, type WorkerLease } from "@/lib/database/worker-tenant-context";
import type { NormalizedWebhookPayload } from "@/lib/queue/webhook-queue";

type WebhookRow = { id: string; payloadCiphertext: string | null; payloadIv: string | null; payloadAuthTag: string | null; attempts: number; lockedAt: Date };
type OutboundClaim = { id: string; lockedAt: Date };

export async function claimWebhookEvents(limit = 10) {
  const batchSize = Math.max(1, Math.min(50, Math.trunc(limit)));
  return prisma.$transaction(async (tx) => {
    // Use PostgreSQL's live clock for expiry and eligibility. NOW() is fixed at
    // transaction start; with these timestamp(3) columns it can round availableAt
    // just ahead of that value, leaving the recovered row FAILED until a later
    // poll. Backdate only the recovery availability by 1ms to absorb that storage
    // precision while keeping all lease comparisons on the database clock.
    await tx.$executeRaw(Prisma.sql`
      UPDATE "WebhookEvent"
      SET "status" = 'DEAD_LETTER', "lockedAt" = NULL,
          "lastErrorCode" = 'legacy_event_payload_unavailable', "updatedAt" = clock_timestamp()
      WHERE "status" IN ('PROCESSING', 'FAILED') AND "payloadCiphertext" IS NULL
    `);
    await tx.$executeRaw(Prisma.sql`
      UPDATE "WebhookEvent"
      SET "status" = 'DEAD_LETTER', "lockedAt" = NULL,
          "lastErrorCode" = 'worker_lease_expired_max_attempts', "updatedAt" = clock_timestamp()
      WHERE "status" = 'PROCESSING'
        AND "lockedAt" < clock_timestamp() - (${JOB_LEASE_MS} * INTERVAL '1 millisecond')
        AND "attempts" >= ${MAX_JOB_ATTEMPTS}
    `);
    await tx.$executeRaw(Prisma.sql`
      UPDATE "WebhookEvent"
      SET "status" = 'FAILED', "lockedAt" = NULL,
          "availableAt" = clock_timestamp() - INTERVAL '1 millisecond',
          "lastErrorCode" = 'worker_lease_expired', "updatedAt" = clock_timestamp()
      WHERE "status" = 'PROCESSING'
        AND "lockedAt" < clock_timestamp() - (${JOB_LEASE_MS} * INTERVAL '1 millisecond')
        AND "attempts" < ${MAX_JOB_ATTEMPTS}
    `);
    return tx.$queryRaw<WebhookRow[]>(Prisma.sql`
      WITH selected AS (
        SELECT "id" FROM "WebhookEvent"
        WHERE "status" IN ('PENDING', 'FAILED') AND "availableAt" <= clock_timestamp() AND "attempts" < ${MAX_JOB_ATTEMPTS}
        ORDER BY "availableAt" ASC, "receivedAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${batchSize}
      )
      UPDATE "WebhookEvent" AS event
      SET "status" = 'PROCESSING', "attempts" = event."attempts" + 1,
          "lockedAt" = clock_timestamp(), "lastErrorCode" = NULL, "updatedAt" = clock_timestamp()
      FROM selected WHERE event."id" = selected."id"
      RETURNING event."id", event."payloadCiphertext", event."payloadIv", event."payloadAuthTag", event."attempts", event."lockedAt"
    `);
  });
}

async function finishWebhook(event: WebhookRow, status: WebhookEventStatus, lastErrorCode: string | null = null, delayMs = 0) {
  await prisma.webhookEvent.updateMany({ where: { id: event.id, status: "PROCESSING", lockedAt: event.lockedAt }, data: {
    status, lockedAt: null, lastErrorCode, updatedAt: new Date(),
    ...(status === WebhookEventStatus.PROCESSED || status === WebhookEventStatus.IGNORED
      ? { processedAt: new Date(), payloadCiphertext: null, payloadIv: null, payloadAuthTag: null }
      : { availableAt: new Date(Date.now() + delayMs) }),
  } });
}

export async function processClaimedWebhook(event: WebhookRow) {
  const lease = await prisma.webhookEvent.findFirst({ where: { id: event.id, status: "PROCESSING", lockedAt: event.lockedAt }, select: { id: true } });
  if (!lease) return { processed: 0, ignored: 0, leaseLost: true };
  try {
    const payload = decryptQueuePayload<NormalizedWebhookPayload>(event);
    const statusCount = await applyWhatsAppStatusUpdates(payload.statusUpdates);
    let processed = 0;
    let ignored = 0;
    for (const message of payload.messages) {
      const result = await processInboundWhatsAppMessage(message);
      if (result === "processed") processed += 1;
      else ignored += 1;
    }
    await finishWebhook(event, processed || statusCount ? WebhookEventStatus.PROCESSED : WebhookEventStatus.IGNORED);
    return { processed: processed + statusCount, ignored };
  } catch (error) {
    const nextStatus = event.attempts >= MAX_JOB_ATTEMPTS ? WebhookEventStatus.DEAD_LETTER : WebhookEventStatus.FAILED;
    await finishWebhook(event, nextStatus, "webhook_processing_failed", retryDelayMs(event.attempts));
    return { processed: 0, ignored: 0, failed: true, errorName: error instanceof Error ? error.name : "UnknownError" };
  }
}

export async function processWebhookBatch(limit = 10) {
  const events = await claimWebhookEvents(limit);
  const results = [];
  for (const event of events) results.push(await processClaimedWebhook(event));
  return { claimed: events.length, results };
}

type ExpiredWorkflowClaim = { execution_id: string; workflow_id: string; phone_number_id: string; conversation_id: string; external_message_id: string; attempt: number; dead_letter: boolean };

export async function recoverExpiredWorkflowBatch(limit = 10) {
  const bounded = Math.max(1, Math.min(50, Math.trunc(limit)));
  const claims = await prisma.$queryRaw<ExpiredWorkflowClaim[]>`SELECT * FROM public.claim_expired_workflow_executions(${JOB_LEASE_MS}, ${MAX_JOB_ATTEMPTS}, ${bounded})`;
  const results = [];
  for (const claim of claims) {
    try {
      const result = await withWorkerChannelContext(claim.phone_number_id, async (tx, context) => {
        const execution = await tx.automationExecution.findFirst({ where: { id: claim.execution_id, businessId: context.businessId, organizationId: context.organizationId }, select: { id: true, status: true, attempts: true, errorCode: true } });
        if (!execution) return { status: "missing" as const };
        if (claim.dead_letter) {
          await tx.workflowRecoveryEvent.create({ data: { organizationId: context.organizationId, businessId: context.businessId, executionId: execution.id, type: "DEAD_LETTERED", attempt: execution.attempts, errorCode: execution.errorCode } });
          return { status: "dead_letter" as const };
        }
        await tx.workflowRecoveryEvent.create({ data: { organizationId: context.organizationId, businessId: context.businessId, executionId: execution.id, type: "AUTOMATIC_RETRY_CLAIMED", attempt: execution.attempts, errorCode: execution.errorCode } });
        const conversation = await tx.conversation.findFirst({ where: { id: claim.conversation_id, businessId: context.businessId, whatsappChannelId: context.channelId }, select: { customerPhone: true, customerName: true, autoReplyPaused: true } });
        const message = await tx.message.findFirst({ where: { businessId: context.businessId, conversationId: claim.conversation_id, channelMessageId: claim.external_message_id, direction: "INBOUND" }, select: { messageType: true, content: true, providerTimestamp: true } });
        if (!conversation || !message || conversation.autoReplyPaused) {
          await tx.automationExecution.updateMany({ where: { id: execution.id, businessId: context.businessId, status: "RUNNING" }, data: { status: "DEAD_LETTER", completedAt: new Date(), leaseAt: null, retryAfter: null, errorCode: conversation?.autoReplyPaused ? "human_takeover_before_recovery" : "workflow_recovery_context_unavailable" } });
          await tx.workflowRecoveryEvent.create({ data: { organizationId: context.organizationId, businessId: context.businessId, executionId: execution.id, type: "DEAD_LETTERED", attempt: execution.attempts, errorCode: conversation?.autoReplyPaused ? "human_takeover_before_recovery" : "workflow_recovery_context_unavailable" } });
          return { status: "dead_letter" as const };
        }
        return { status: "ready" as const, message: { phoneNumberId: context.channelId, customerPhone: conversation.customerPhone, customerName: conversation.customerName, externalMessageId: claim.external_message_id, messageType: message.messageType, text: message.content, ...(message.providerTimestamp ? { providerTimestamp: message.providerTimestamp } : {}) } };
      });
      if (!result || result.status !== "ready") { results.push({ executionId: claim.execution_id, status: result?.status ?? "tenant_unavailable" }); continue; }
      const run = await processInboundAutomation({ phoneNumberId: claim.phone_number_id, conversationId: claim.conversation_id, workflowId: claim.workflow_id, message: result.message });
      if (!run.matched) {
        await withWorkerChannelContext(claim.phone_number_id, async (tx, context) => {
          await tx.automationExecution.updateMany({ where: { id: claim.execution_id, businessId: context.businessId, status: "RUNNING" }, data: { status: "DEAD_LETTER", completedAt: new Date(), leaseAt: null, errorCode: "pinned_workflow_unavailable" } });
          await tx.workflowRecoveryEvent.create({ data: { organizationId: context.organizationId, businessId: context.businessId, executionId: claim.execution_id, type: "DEAD_LETTERED", attempt: claim.attempt, errorCode: "pinned_workflow_unavailable" } });
        });
        results.push({ executionId: claim.execution_id, status: "dead_letter" });
      } else results.push({ executionId: claim.execution_id, status: run.status ?? "RUNNING" });
    } catch (error) {
      results.push({ executionId: claim.execution_id, status: "recovery_error", errorName: error instanceof Error ? error.name : "UnknownError" });
    }
  }
  return { claimed: claims.length, results };
}

export async function claimOutboundBatch(limit = 10, onlyJobId?: string) {
  const batchSize = Math.max(1, Math.min(50, Math.trunc(limit)));
  return prisma.$transaction(async (tx) => {
    const ambiguous = await tx.$queryRaw<Array<{ messageId: string }>>(Prisma.sql`
      UPDATE "OutboundMessageJob" SET "status" = 'AMBIGUOUS', "lockedAt" = NULL,
        "lastErrorCode" = 'worker_lease_expired_after_send_started', "updatedAt" = clock_timestamp()
      WHERE "status" = 'PROCESSING' AND "sendStartedAt" IS NOT NULL AND "lockedAt" < clock_timestamp() - (${JOB_LEASE_MS} * INTERVAL '1 millisecond')
      RETURNING "messageId"
    `);
    if (ambiguous.length) await tx.message.updateMany({ where: { id: { in: ambiguous.map((item) => item.messageId) }, deliveryStatus: "PENDING" }, data: { deliveryStatus: "AMBIGUOUS", metadata: { sendErrorCode: "worker_lease_expired_after_send_started" } } });
    await tx.outboundMessageJob.updateMany({
      where: { status: OutboundMessageJobStatus.PROCESSING, sendStartedAt: null, lockedAt: { lt: new Date(Date.now() - JOB_LEASE_MS) }, attempts: { lt: MAX_JOB_ATTEMPTS } },
      data: { status: OutboundMessageJobStatus.QUEUED, lockedAt: null, availableAt: new Date(), lastErrorCode: "worker_lease_expired_before_send" },
    });
    await tx.outboundMessageJob.updateMany({
      where: { status: OutboundMessageJobStatus.PROCESSING, sendStartedAt: null, lockedAt: { lt: new Date(Date.now() - JOB_LEASE_MS) }, attempts: { gte: MAX_JOB_ATTEMPTS } },
      data: { status: OutboundMessageJobStatus.DEAD_LETTER, lockedAt: null, lastErrorCode: "worker_lease_expired_max_attempts" },
    });
    const claimed = await tx.$queryRaw<OutboundClaim[]>(Prisma.sql`
      WITH selected AS (
        SELECT "id" FROM "OutboundMessageJob"
        WHERE "status" = 'QUEUED' AND "availableAt" <= clock_timestamp() AND "attempts" < ${MAX_JOB_ATTEMPTS}
          AND (${onlyJobId ?? null}::text IS NULL OR "id" = ${onlyJobId ?? null})
        ORDER BY "availableAt" ASC, "createdAt" ASC
        FOR UPDATE SKIP LOCKED
        LIMIT ${batchSize}
      )
      UPDATE "OutboundMessageJob" AS job
      SET "status" = 'PROCESSING', "attempts" = job."attempts" + 1, "lockedAt" = clock_timestamp(), "sendStartedAt" = NULL, "updatedAt" = clock_timestamp()
      FROM selected WHERE job."id" = selected."id"
      RETURNING job."id", job."lockedAt"
    `);
    return claimed;
  });
}

async function completeOutbound(claim: OutboundClaim, messageId: string, result: Awaited<ReturnType<typeof sendWhatsAppTextMessageWithCredential>>) {
  const lease: WorkerLease = { jobId: claim.id, lockedAt: claim.lockedAt };
  return withWorkerOutboundContext(lease, async (tx, context) => {
    const where = { id: messageId, businessId: context.businessId, conversationId: (await tx.outboundMessageJob.findFirstOrThrow({ where: { id: claim.id, lockedAt: claim.lockedAt }, select: { conversationId: true } })).conversationId, whatsappChannelId: context.channelId };
    if (result.ok) {
      await tx.message.updateMany({ where, data: { channelMessageId: result.messageId, deliveryStatus: "SENT" } });
      await tx.outboundMessageJob.updateMany({ where: { id: claim.id, businessId: context.businessId, status: "PROCESSING", lockedAt: claim.lockedAt }, data: { status: "SENT", sentAt: new Date(), lockedAt: null, lastErrorCode: null } });
      return "sent" as const;
    }
    if (result.ambiguous) {
      await tx.message.updateMany({ where, data: { deliveryStatus: "AMBIGUOUS", metadata: { sendErrorCode: result.errorCode } } });
      await tx.outboundMessageJob.updateMany({ where: { id: claim.id, businessId: context.businessId, status: "PROCESSING", lockedAt: claim.lockedAt }, data: { status: "AMBIGUOUS", lockedAt: null, lastErrorCode: result.errorCode } });
      return "ambiguous" as const;
    }
    const job = await tx.outboundMessageJob.findFirstOrThrow({ where: { id: claim.id, businessId: context.businessId, status: "PROCESSING", lockedAt: claim.lockedAt }, select: { attempts: true } });
    if (isRetryableProviderError(result.errorCode, result.retryable) && job.attempts < MAX_JOB_ATTEMPTS) {
      await tx.outboundMessageJob.updateMany({ where: { id: claim.id, businessId: context.businessId, lockedAt: claim.lockedAt }, data: { status: "QUEUED", lockedAt: null, lastErrorCode: result.errorCode, availableAt: new Date(Date.now() + retryDelayMs(job.attempts)) } });
      return "retry" as const;
    }
    const deadLetter = isRetryableProviderError(result.errorCode, result.retryable);
    await tx.message.updateMany({ where, data: { deliveryStatus: "FAILED", metadata: { sendErrorCode: result.errorCode } } });
    await tx.outboundMessageJob.updateMany({ where: { id: claim.id, businessId: context.businessId, status: "PROCESSING", lockedAt: claim.lockedAt }, data: { status: deadLetter ? "DEAD_LETTER" : "FAILED", lockedAt: null, lastErrorCode: result.errorCode } });
    const failedJob = await tx.outboundMessageJob.findFirst({ where: { id: claim.id, businessId: context.businessId }, select: { idempotencyKey: true } });
    const campaignMatch = failedJob?.idempotencyKey.match(/^broadcast:([^:]+):/);
    if (campaignMatch) await maybeAutoPauseCampaign(tx, context, campaignMatch[1]).catch(() => false);
    return "failed" as const;
  });
}

export async function processClaimedOutbound(claim: OutboundClaim) {
  const lease: WorkerLease = { jobId: claim.id, lockedAt: claim.lockedAt };
  const prepared = await withWorkerOutboundContext(lease, async (tx, context) => {
    const job = await tx.outboundMessageJob.findFirst({
      where: { id: claim.id, businessId: context.businessId, status: "PROCESSING", lockedAt: claim.lockedAt },
      include: { message: true, conversation: { include: { messages: { where: { businessId: context.businessId, direction: "INBOUND" }, orderBy: { createdAt: "desc" }, take: 1 } } } },
    });
    if (!job) return { status: "missing" as const };
    const metadata = job.message.metadata && typeof job.message.metadata === "object" && !Array.isArray(job.message.metadata) ? job.message.metadata as Record<string, unknown> : {};
    const sourceInboundMessageId = typeof metadata.sourceInboundMessageId === "string" ? metadata.sourceInboundMessageId : null;
    if (job.message.role === "ASSISTANT" && (job.conversation.autoReplyPaused || (sourceInboundMessageId && job.conversation.messages[0]?.channelMessageId !== sourceInboundMessageId))) {
      await tx.message.updateMany({ where: { id: job.messageId, businessId: context.businessId, conversationId: job.conversationId }, data: { deliveryStatus: "CANCELLED" } });
      await tx.outboundMessageJob.updateMany({ where: { id: job.id, businessId: context.businessId, status: "PROCESSING", lockedAt: claim.lockedAt }, data: { status: "CANCELLED", lockedAt: null, lastErrorCode: job.conversation.autoReplyPaused ? "human_takeover_before_send" : "superseded_by_newer_customer_message" } });
      return { status: "cancelled" as const };
    }
    const jobPayload = job.payload && typeof job.payload === "object" && !Array.isArray(job.payload) ? job.payload as Record<string, unknown> : null;
    if (jobPayload?.kind === "template") {
      const tpl = jobPayload as unknown as OutboundTemplatePayload;
      const eligibility = await checkTemplateSendEligibility(tx, context, {
        templateId: tpl.templateId,
        templateName: tpl.templateName,
        templateLanguage: tpl.language,
        channelId: context.channelId,
        customerPhone: job.conversation.customerPhone,
      });
      if (!eligibility.eligible) {
        await tx.message.updateMany({
          where: { id: job.messageId, businessId: context.businessId, conversationId: job.conversationId },
          data: { deliveryStatus: "FAILED", metadata: { sendErrorCode: eligibility.reason, sendErrorDetail: eligibility.message } },
        });
        await tx.outboundMessageJob.updateMany({
          where: { id: job.id, businessId: context.businessId, status: "PROCESSING", lockedAt: claim.lockedAt },
          data: { status: "FAILED", lockedAt: null, lastErrorCode: eligibility.reason },
        });
        return { status: "failed" as const, reason: eligibility.reason };
      }
      let components: unknown[];
      try {
        components = validateAndBuildTemplateComponents(eligibility.template.components, tpl.params ?? {});
      } catch (error) {
        const reason = error instanceof TemplateParameterError ? "invalid_template_parameters" : "template_build_failed";
        const detail = error instanceof Error ? error.message : "Invalid template parameters.";
        await tx.message.updateMany({
          where: { id: job.messageId, businessId: context.businessId, conversationId: job.conversationId },
          data: { deliveryStatus: "FAILED", metadata: { sendErrorCode: reason, sendErrorDetail: detail } },
        });
        await tx.outboundMessageJob.updateMany({
          where: { id: job.id, businessId: context.businessId, status: "PROCESSING", lockedAt: claim.lockedAt },
          data: { status: "FAILED", lockedAt: null, lastErrorCode: reason },
        });
        return { status: "failed" as const, reason };
      }
      const channel = await getWorkerChannelCredential(tx, context);
      const marked = await tx.outboundMessageJob.updateMany({ where: { id: job.id, businessId: context.businessId, status: "PROCESSING", lockedAt: claim.lockedAt }, data: { sendStartedAt: new Date() } });
      if (!marked.count) return { status: "lease_lost" as const };
      return {
        status: "ready" as const,
        kind: "template" as const,
        channel,
        recipientPhone: job.conversation.customerPhone,
        messageId: job.messageId,
        templateName: eligibility.template.name,
        languageCode: eligibility.template.language,
        components,
      };
    }

    const channel = await getWorkerChannelCredential(tx, context);
    const marked = await tx.outboundMessageJob.updateMany({ where: { id: job.id, businessId: context.businessId, status: "PROCESSING", lockedAt: claim.lockedAt }, data: { sendStartedAt: new Date() } });
    if (!marked.count) return { status: "lease_lost" as const };
    return { status: "ready" as const, kind: "text" as const, channel, recipientPhone: job.conversation.customerPhone, text: job.message.content, messageId: job.messageId };
  });
  if (!prepared) return { status: "lease_lost" };
  if (prepared.status !== "ready") return { status: prepared.status };
  const result = !prepared.channel
    ? { ok: false as const, messageId: null, errorCode: "channel_unavailable", ambiguous: false }
    : prepared.kind === "template"
      ? await sendWhatsAppTemplateMessageWithCredential({
          channel: prepared.channel,
          recipientPhone: prepared.recipientPhone,
          templateName: prepared.templateName,
          languageCode: prepared.languageCode,
          components: prepared.components,
        })
      : await sendWhatsAppTextMessageWithCredential({ channel: prepared.channel, recipientPhone: prepared.recipientPhone, text: prepared.text });
  const saved = await completeOutbound(claim, prepared.messageId, result);
  return { status: saved ?? "lease_lost" };
}

export async function processOutboundBatch(limit = 10) {
  const jobs = await claimOutboundBatch(limit);
  const results = [];
  for (const job of jobs) {
    try { results.push(await processClaimedOutbound(job)); }
    catch { results.push({ status: "persistence_error" }); }
  }
  return { claimed: jobs.length, results };
}

export async function cleanExpiredRateLimitCounters(limit = 1000) {
  const bounded = Math.max(1, Math.min(10_000, Math.trunc(limit)));
  return prisma.$executeRaw(Prisma.sql`
    DELETE FROM "RateLimitCounter" WHERE "key" IN (
      SELECT "key" FROM "RateLimitCounter" WHERE "resetAt" < NOW() ORDER BY "resetAt" LIMIT ${bounded} FOR UPDATE SKIP LOCKED
    )
  `);
}
