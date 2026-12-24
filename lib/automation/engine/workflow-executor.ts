import { evaluateConditionExpression, type ConditionContext } from "@/lib/automation/conditions";
import { getBusinessClock, isBusinessOpen } from "@/lib/automation/runtime-context";
import { detectLanguageWithConfidence } from "@/lib/ai/services/intent-detector";
import { createHash } from "node:crypto";
import { Prisma, AutomationExecutionStatus, AutomationStepStatus } from "@/generated/prisma/client";
import { generateReceptionistDecision } from "@/lib/ai/receptionist";
import { createAIStorage } from "@/lib/ai/services/ai-storage";
import { withWorkerChannelContext } from "@/lib/database/worker-tenant-context";
import type { WorkerTenantContext } from "@/lib/database/tenant-authorization";
import { enqueueOutboundMessage } from "@/lib/queue/outbound-outbox";
import { nextWorkflowNode, validateWorkflowDefinition, type WorkflowDefinition, type WorkflowNode } from "@/lib/automation/schemas/workflow.schema";
import type { NormalizedWhatsAppMessage } from "@/types/api";
import { executeBookingCreateRequestNode } from "@/lib/booking/workflow-booking-node";
import { executeSendTemplateNode, WorkflowTemplateNodeError } from "@/lib/whatsapp/workflow-template-node";
import { updateBookingRequestForConversation, updateLeadForConversation, upsertLeadForConversation } from "@/lib/services/crm-service";
import { changeContactTag, ContactServiceError } from "@/lib/services/contact-service";
import { assignConversationForAutomation, ConversationAccessError, createConversationNote } from "@/lib/services/conversation-service";
import { createDomainEventNotifications, createWorkflowNotifications } from "@/lib/services/notification-service";
import { JOB_LEASE_MS, MAX_JOB_ATTEMPTS, retryDelayMs } from "@/lib/queue/retry-policy";
import type { DomainEventCause } from "@/lib/automation/events/domain-event-schema";
import { DomainEventSourceKind } from "@/generated/prisma/client";
import { recordConversationStatusEvents } from "@/lib/services/conversation-service";

type ExecutionBootstrap = {
  executionId: string;
  workflowId: string;
  versionId: string;
  definition: WorkflowDefinition;
  attempts: number;
  status: AutomationExecutionStatus;
  errorCode: string | null;
};

const permanentExecutionErrors = new Set(["conversation_not_available", "lead_not_found", "booking_request_not_found", "contact_tag_not_found", "invalid_automation_assignee", "empty_automation_reply", "workflow_cycle_detected", "workflow_node_missing", "workflow_step_limit_exceeded"]);

function matchesTrigger(definition: WorkflowDefinition, text: string) {
  const trigger = definition.nodes.find((node) => node.kind === "trigger.incoming_message");
  const keyword = trigger?.config.keyword?.trim();
  return Boolean(trigger && (!keyword || text.toLocaleLowerCase().includes(keyword.toLocaleLowerCase())));
}

function safeResult(value: unknown): Prisma.InputJsonValue | typeof Prisma.JsonNull {
  return value && typeof value === "object" ? value as Prisma.InputJsonValue : Prisma.JsonNull;
}

async function createOrLoadExecution(tx: Parameters<Parameters<typeof withWorkerChannelContext>[1]>[0], context: WorkerTenantContext, workflow: {
  id: string; organizationId: string; businessId: string; activeVersion: number | null; activeVersionRecord: { id: string; definition: Prisma.JsonValue } | null;
}, message: NormalizedWhatsAppMessage, conversationId: string): Promise<ExecutionBootstrap | null> {
  if (!workflow.activeVersion || !workflow.activeVersionRecord) return null;
  const validation = validateWorkflowDefinition(workflow.activeVersionRecord.definition);
  if (!validation.definition || validation.issues.length || !matchesTrigger(validation.definition, message.text)) return null;
  const idempotencyKey = createHash("sha256").update(`${workflow.id}:${workflow.activeVersion}:${message.externalMessageId}`).digest("hex");
  let execution = await tx.automationExecution.findUnique({ where: { idempotencyKey }, select: { id: true, status: true, attempts: true, errorCode: true, retryAfter: true } });
  if (!execution) {
    await tx.automationExecution.createMany({ data: [{
      organizationId: context.organizationId, businessId: context.businessId, workflowId: workflow.id,
      workflowVersionId: workflow.activeVersionRecord.id, conversationId, triggerEventId: message.externalMessageId, idempotencyKey,
      sourceType: "WHATSAPP_MESSAGE", sourceId: message.externalMessageId, correlationId: `inbound:${message.externalMessageId}`,
      workflowDepth: 0,
    }], skipDuplicates: true });
    execution = await tx.automationExecution.findUnique({ where: { idempotencyKey }, select: { id: true, status: true, attempts: true, errorCode: true, retryAfter: true } });
  }
  if (!execution) return null;
  if (execution.status === AutomationExecutionStatus.FAILED && execution.attempts < MAX_JOB_ATTEMPTS && !permanentExecutionErrors.has(execution.errorCode ?? "") && (!execution.retryAfter || execution.retryAfter <= new Date())) {
    const claimed = await tx.automationExecution.updateMany({ where: { id: execution.id, status: AutomationExecutionStatus.FAILED, attempts: execution.attempts }, data: {
      status: AutomationExecutionStatus.RUNNING, attempts: { increment: 1 }, completedAt: null, errorCode: null, leaseAt: new Date(), retryAfter: null,
    } });
    if (claimed.count) await tx.workflowRecoveryEvent.create({ data: { organizationId: context.organizationId, businessId: context.businessId, executionId: execution.id, type: "AUTOMATIC_RETRY_CLAIMED", attempt: execution.attempts + 1, errorCode: execution.errorCode } });
    execution = await tx.automationExecution.findUnique({ where: { id: execution.id }, select: { id: true, status: true, attempts: true, errorCode: true, retryAfter: true } });
  }
  return execution ? { executionId: execution.id, workflowId: workflow.id, versionId: workflow.activeVersionRecord.id, definition: validation.definition, attempts: execution.attempts, status: execution.status, errorCode: execution.errorCode } : null;
}

async function loadBusinessInput(tx: Parameters<Parameters<typeof withWorkerChannelContext>[1]>[0], context: WorkerTenantContext) {
  return tx.business.findFirst({
    where: { id: context.businessId, organizationId: context.organizationId },
    include: { botSetting: true },
  });
}

async function executeNodeAction(node: WorkflowNode, input: {
  phoneNumberId: string; conversationId: string; message: NormalizedWhatsAppMessage; businessName: string;
  context: WorkerTenantContext; executionId: string; cause?: DomainEventCause;
}) {
  if (node.kind === "whatsapp.send_text") {
    const text = node.config.text.replace(/\{\{(businessName|customerName|message)\}\}/g, (_match: string, key: string) => ({
      businessName: input.businessName, customerName: input.message.customerName ?? "", message: input.message.text,
    })[key as "businessName" | "customerName" | "message"]).trim().slice(0, 4096);
    if (!text) throw new Error("empty_automation_reply");
    return withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const idempotencyKey = `automation:${input.executionId}:${node.id}`;
      const priorJob = await tx.outboundMessageJob.findUnique({ where: { idempotencyKey }, select: { id: true } });
      if (priorJob) return { queued: true, recovered: true };
      const conversation = await tx.conversation.findFirst({
        where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId, autoReplyPaused: false,
          messages: { some: { businessId: context.businessId, channelMessageId: input.message.externalMessageId, direction: "INBOUND" } } },
        select: { id: true, customerPhone: true },
      });
      if (!conversation) throw new Error("conversation_not_available");
      const outbound = await tx.message.create({ data: {
        businessId: context.businessId, conversationId: conversation.id, whatsappChannelId: context.channelId,
        direction: "OUTBOUND", role: "ASSISTANT", messageType: "text", content: text, deliveryStatus: "PENDING",
        metadata: { automationExecutionId: input.executionId, automationNodeId: node.id, sourceInboundMessageId: input.message.externalMessageId },
      } });
      await enqueueOutboundMessage(tx, {
        organizationId: context.organizationId, businessId: context.businessId, channelId: context.channelId,
        conversationId: conversation.id, messageId: outbound.id,
        idempotencyKey,
      });
      return { queued: true };
    });
  }

  if (node.kind === "crm.capture_lead") {
    return withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const conversation = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId, autoReplyPaused: false }, select: { customerName: true, customerPhone: true } });
      if (!conversation) throw new Error("conversation_not_available");
      const lead = await upsertLeadForConversation(tx, context, { conversationId: input.conversationId, customerPhone: conversation.customerPhone, leadData: {
        name: conversation.customerName, phone: conversation.customerPhone, serviceNeeded: node.config.serviceNeeded,
      }, cause: input.cause });
      return { createdOrUpdated: true, recordType: "lead", leadId: lead.id, status: lead.status };
    });
  }

  if (node.kind === "crm.update_lead") {
    return withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const lead = await updateLeadForConversation(tx, context, input.conversationId, node.config);
      if (!lead) throw new Error("lead_not_found");
      return { updated: true, recordType: "lead", leadId: lead.id, status: lead.status };
    });
  }

  if (node.kind === "crm.add_contact_tag" || node.kind === "crm.remove_contact_tag") {
    return withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const conversation = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId }, select: { contactId: true } });
      if (!conversation?.contactId) throw new Error("conversation_not_available");
      const changed = await changeContactTag(tx, context, { contactId: conversation.contactId, tagId: node.config.tagId, add: node.kind === "crm.add_contact_tag", cause: input.cause });
      return { updated: true, action: node.kind === "crm.add_contact_tag" ? "contact_tag_added" : "contact_tag_removed", tagId: changed.tagId };
    });
  }

  if (node.kind === "conversation.internal_note") {
    return withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const result = await createConversationNote(tx, {
        businessId: context.businessId, conversationId: input.conversationId, channelId: context.channelId,
        content: node.config.content, source: "AUTOMATION", idempotencyKey: `automation-note:${input.executionId}:${node.id}`,
        automationExecutionId: input.executionId, automationNodeId: node.id,
      });
      return { noteCreated: true, noteId: result.note.id, duplicate: result.duplicate };
    });
  }

  if (node.kind === "conversation.assign_agent") {
    return withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      try {
        const result = await assignConversationForAutomation(tx, { businessId: context.businessId, organizationId: context.organizationId, channelId: context.channelId, conversationId: input.conversationId, agentUserId: node.config.agentUserId, executionId: input.executionId, nodeId: node.id, cause: input.cause });
        return { assigned: true, assignedToUserId: result.assignedToUserId, changed: result.changed };
      } catch (error) {
        if (error instanceof ConversationAccessError && error.status === 422) throw new Error("invalid_automation_assignee");
        throw error;
      }
    });
  }

  if (node.kind === "conversation.notify_team") {
    return withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const result = await createWorkflowNotifications(tx, context, {
        conversationId: input.conversationId, executionId: input.executionId, nodeId: node.id,
        title: node.config.title, body: node.config.body, audience: node.config.audience,
      });
      return { notificationCreated: result.created, recipients: result.recipients };
    });
  }

  if (node.kind === "whatsapp.send_template") {
    return withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const conversation = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId, autoReplyPaused: false }, select: { customerName: true, customerPhone: true } });
      if (!conversation) throw new Error("conversation_not_available");
      try {
        return await executeSendTemplateNode(tx, context, {
          channelId: context.channelId,
          conversationId: input.conversationId,
          customerName: conversation.customerName,
          customerPhone: conversation.customerPhone,
          executionId: input.executionId,
          nodeId: node.id,
          config: node.config,
        });
      } catch (error) {
        if (error instanceof WorkflowTemplateNodeError) throw new Error(`template_ineligible:${error.reason}`);
        throw error;
      }
    });
  }
  if (node.kind === "booking.create_request") {
    return withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const conversation = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId, autoReplyPaused: false }, select: { customerName: true, customerPhone: true } });
      if (!conversation) throw new Error("conversation_not_available");
      return executeBookingCreateRequestNode(tx, context, {
        conversationId: input.conversationId,
        customerName: conversation.customerName,
        customerPhone: conversation.customerPhone,
        config: node.config,
        cause: input.cause,
      });
    });
  }

  if (node.kind === "booking.update_request") {
    return withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const booking = await updateBookingRequestForConversation(tx, context, input.conversationId, node.config);
      if (!booking) throw new Error("booking_request_not_found");
      return { updated: true, recordType: "booking_request", bookingId: booking.id, status: booking.status, confirmationRequired: true, appointmentConfirmed: false };
    });
  }

  if (node.kind === "conversation.handover" || node.kind === "conversation.pause_ai") {
    return withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const prior = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId }, select: { status: true, statusRevision: true } });
      if (!prior) throw new Error("conversation_not_available");
      const status = node.kind === "conversation.handover" ? "NEEDS_HUMAN" : prior.status;
      const changedStatus = status !== prior.status;
      const updated = await tx.conversation.updateMany({
        where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId, status: prior.status, statusRevision: prior.statusRevision },
        data: { ...(node.kind === "conversation.handover" ? { status, autoReplyPaused: true } : { autoReplyPaused: true }), ...(changedStatus ? { statusRevision: { increment: 1 } } : {}) },
      });
      if (!updated.count) throw new Error("conversation_state_changed");
      if (changedStatus) {
        const revision = await tx.conversation.findFirstOrThrow({ where: { id: input.conversationId, businessId: context.businessId }, select: { statusRevision: true } });
        await recordConversationStatusEvents(tx, context, { conversationId: input.conversationId, previousStatus: prior.status, status, revision: revision.statusRevision,
          sourceKind: DomainEventSourceKind.WORKFLOW, cause: input.cause, handoverReason: "workflow" });
      }
      if (node.kind === "conversation.handover") await createDomainEventNotifications(tx, { organizationId: context.organizationId, businessId: context.businessId,
        conversationId: input.conversationId, eventKey: `human-assistance:${input.executionId}:${node.id}`, type: "HUMAN_SUPPORT_REQUESTED",
        title: "Human assistance requested", body: "A workflow handed this conversation to your team.", href: `/conversations/${input.conversationId}` });
      return { handover: node.kind === "conversation.handover", paused: true };
    });
  }

  if (node.kind === "ai.reply") {
    const prior = await withWorkerChannelContext(input.phoneNumberId, (tx) => tx.outboundMessageJob.findUnique({ where: { idempotencyKey: `automation:${input.executionId}:${node.id}` }, select: { id: true } }));
    if (prior) return { queued: true, recovered: true };
    const prepared = await withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const business = await loadBusinessInput(tx, context);
      const conversation = await tx.conversation.findFirst({
        where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId, autoReplyPaused: false },
        include: { messages: { where: { businessId: context.businessId }, orderBy: { createdAt: "desc" }, take: 24 } },
      });
      return business && conversation ? { business, history: [...conversation.messages].reverse() } : null; // latest 12, chronological
    });
    if (!prepared) throw new Error("conversation_not_available");
    const business = prepared.business;
    const storage = createAIStorage(async (operation) => {
      const result = await withWorkerChannelContext(input.phoneNumberId, operation);
      if (result === null) throw new Error("worker_tenant_context_unavailable");
      return result;
    }, { organizationId: input.context.organizationId, businessId: input.context.businessId });
    const decision = await generateReceptionistDecision({
      businessId: business.id, organizationId: business.organizationId, businessName: business.name, businessCategory: business.category,
      customerName: input.message.customerName, customerPhone: input.message.customerPhone, customerMessage: input.message.text,
      openingHours: business.botSetting?.openingHours, location: business.location, servicesOffered: business.botSetting?.servicesOffered,
      pricingNotes: business.botSetting?.pricingNotes, businessDescription: business.botSetting?.businessDescription,
      responseLanguage: business.botSetting?.responseLanguage, responseStyle: business.botSetting?.responseStyle,
      customInstructions: business.botSetting?.customInstructions, greetingMessage: business.botSetting?.greetingMessage,
      fallbackMessage: business.botSetting?.fallbackMessage, maxResponseLength: business.botSetting?.maxResponseLength,
      toneOfVoice: business.botSetting?.toneOfVoice, escalationMessage: business.botSetting?.escalationMessage ?? "A team member will reply shortly.",
      recentMessages: prepared.history.filter((item) => item.channelMessageId !== input.message.externalMessageId).map((item) => ({ role: item.role === "CUSTOMER" ? "customer" as const : "assistant" as const, content: item.content })),
      source: "WHATSAPP",
    }, storage);
    const text = decision.replyText.trim();
    if (!text) return { queued: false };
    const result = await withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const conversation = await tx.conversation.findFirst({
        where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId, autoReplyPaused: false,
          messages: { some: { channelMessageId: input.message.externalMessageId, direction: "INBOUND", businessId: context.businessId } } },
        select: { id: true, status: true, statusRevision: true },
      });
      if (!conversation) throw new Error("conversation_not_available");
      const outbound = await tx.message.create({ data: {
        businessId: context.businessId, conversationId: conversation.id, whatsappChannelId: context.channelId,
        direction: "OUTBOUND", role: "ASSISTANT", messageType: "text", content: text, deliveryStatus: "PENDING",
        metadata: { automationExecutionId: input.executionId, automationNodeId: node.id, sourceInboundMessageId: input.message.externalMessageId,
          intent: decision.intent, sourceChunkIds: decision.sourceChunkIds ?? [] } as Prisma.InputJsonValue,
      } });
      await enqueueOutboundMessage(tx, { organizationId: context.organizationId, businessId: context.businessId, channelId: context.channelId,
        conversationId: input.conversationId, messageId: outbound.id, idempotencyKey: `automation:${input.executionId}:${node.id}` });
      if (decision.needsHumanFollowUp) {
        const changedStatus = conversation.status !== "NEEDS_HUMAN";
        const statusUpdate = await tx.conversation.updateMany({ where: { id: conversation.id, businessId: context.businessId, status: conversation.status, statusRevision: conversation.statusRevision },
          data: { status: "NEEDS_HUMAN", ...(changedStatus ? { statusRevision: { increment: 1 } } : {}), unansweredCount: { increment: 1 } } });
        if (statusUpdate.count && changedStatus) {
          const revised = await tx.conversation.findFirstOrThrow({ where: { id: conversation.id, businessId: context.businessId }, select: { statusRevision: true } });
          await recordConversationStatusEvents(tx, context, { conversationId: conversation.id, previousStatus: conversation.status, status: "NEEDS_HUMAN", revision: revised.statusRevision,
            sourceKind: DomainEventSourceKind.WORKFLOW, cause: input.cause, handoverReason: "workflow" });
        }
      }
      return { queued: true, responsePreview: text.slice(0, 180), provider: decision.provider ?? "unknown", model: decision.model ?? null,
        selectedLanguage: decision.selectedLanguage ?? null, intent: decision.intent ?? null,
        responseConfidence: decision.responseConfidence, responseConfidenceSource: decision.responseConfidenceSource,
        responseConfidenceAt: decision.responseConfidenceAt,
        knowledgeSources: (decision.sources ?? []).filter((source) => decision.sourceChunkIds?.includes(source.id)).slice(0, 5).map((source) => ({
          chunkId: source.id, title: source.title, sourceType: source.sourceType,
          ...(typeof source.score === "number" ? { score: source.score } : {}),
        })) };
    });
    return result ?? { queued: false };
  }
  return {};
}

export async function processInboundAutomation(input: {
  phoneNumberId: string; conversationId: string; message: NormalizedWhatsAppMessage; workflowId?: string;
}): Promise<{ matched: boolean; status?: string; retryable?: boolean }> {
  const candidates = await withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
    const workflows = await tx.automationWorkflow.findMany({
      where: { businessId: context.businessId, organizationId: context.organizationId, status: "ACTIVE", activeVersion: { not: null }, ...(input.workflowId ? { id: input.workflowId } : {}) },
      include: { activeVersionRecord: { select: { id: true, definition: true, version: true } } },
      orderBy: [{ priority: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    });
    return workflows.map((workflow) => ({
      id: workflow.id, organizationId: workflow.organizationId, businessId: workflow.businessId, activeVersion: workflow.activeVersion,
      activeVersionRecord: workflow.activeVersionRecord,
      validation: validateWorkflowDefinition(workflow.activeVersionRecord?.definition), context,
    }));
  });
  if (!candidates?.length) return { matched: false };
  const candidate = candidates.find((item) => item.validation.definition && item.validation.issues.length === 0 && matchesTrigger(item.validation.definition, input.message.text));
  if (!candidate?.validation.definition || !candidate.activeVersionRecord || candidate.activeVersion === null) return { matched: false };

  const execution = await withWorkerChannelContext(input.phoneNumberId, (tx, context) => createOrLoadExecution(tx, context, {
    id: candidate.id, organizationId: candidate.organizationId, businessId: candidate.businessId,
    activeVersion: candidate.activeVersion, activeVersionRecord: candidate.activeVersionRecord,
  }, input.message, input.conversationId));
  if (!execution) return { matched: false };
  const existing = await withWorkerChannelContext(input.phoneNumberId, (tx) => tx.automationExecution.findUnique({ where: { id: execution.executionId }, select: { status: true } }));
  if (existing?.status !== AutomationExecutionStatus.RUNNING) {
    return { matched: true, status: existing?.status ?? "SKIPPED", retryable: existing?.status === AutomationExecutionStatus.FAILED && execution.attempts < MAX_JOB_ATTEMPTS && !permanentExecutionErrors.has(execution.errorCode ?? "") };
  }

  const definition = execution.definition;
  const nodes = new Map(definition.nodes.map((node) => [node.id, node]));
  const trigger = definition.nodes.find((node) => node.kind === "trigger.incoming_message")!;
  const eventCause: DomainEventCause = { eventId: `inbound:${input.message.externalMessageId}`, correlationId: `inbound:${input.message.externalMessageId}`,
    workflowId: execution.workflowId, executionId: execution.executionId, depth: 0, workflowPath: [], transitionCount: 0 };
  const businessName = (await withWorkerChannelContext(input.phoneNumberId, async (tx, context) => (await tx.business.findUnique({ where: { id: context.businessId }, select: { name: true } }))?.name)) ?? "the business";
  let nodeId: string | undefined = trigger.id;
  let branch: "true" | "false" | undefined;
  const visited = new Set<string>();
  let errorCode: string | undefined;
  let terminal = false;
  const aiConditionContext: ConditionContext = {};
  let lastStepStartedAtMs = 0;

  for (let count = 0; nodeId && count < 40; count += 1) {
    if (visited.has(nodeId)) { errorCode = "workflow_cycle_detected"; break; }
    visited.add(nodeId);
    const node = nodes.get(nodeId);
    if (!node) { errorCode = "workflow_node_missing"; break; }
    const currentNodeId = nodeId;
    lastStepStartedAtMs = Math.max(Date.now(), lastStepStartedAtMs + 1);
    const stepStartedAt = new Date(lastStepStartedAtMs);
    let expressionTrace: ReturnType<typeof evaluateConditionExpression>["trace"] | undefined = undefined;
    let expressionOutcome: boolean | "unknown" | undefined;
    const stepState = await withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const prior = await tx.automationExecutionStep.findUnique({ where: { executionId_nodeId: { executionId: execution.executionId, nodeId: currentNodeId } } });
      if (prior?.status === AutomationStepStatus.SUCCEEDED) return { state: "done" as const, summary: prior.resultSummary };
      if (prior?.status === AutomationStepStatus.RUNNING) {
        if (prior.startedAt.getTime() > Date.now() - JOB_LEASE_MS) return { state: "busy" as const };
        const claimed = await tx.automationExecutionStep.updateMany({ where: { id: prior.id, status: AutomationStepStatus.RUNNING, startedAt: prior.startedAt }, data: {
          startedAt: stepStartedAt, attempts: { increment: 1 }, errorCode: null, completedAt: null,
        } });
        return claimed.count ? { state: "resume" as const } : { state: "busy" as const };
      }
      if (prior?.status === AutomationStepStatus.FAILED) {
        if (prior.attempts >= MAX_JOB_ATTEMPTS) return { state: "exhausted" as const };
        const claimed = await tx.automationExecutionStep.updateMany({ where: { id: prior.id, status: AutomationStepStatus.FAILED, attempts: prior.attempts }, data: {
          status: AutomationStepStatus.RUNNING, startedAt: stepStartedAt, completedAt: null, errorCode: null, attempts: { increment: 1 },
        } });
        return claimed.count ? { state: "resume" as const } : { state: "busy" as const };
      }
      await tx.automationExecutionStep.create({ data: { executionId: execution.executionId, nodeId: currentNodeId, status: AutomationStepStatus.RUNNING, attempts: 1, startedAt: stepStartedAt } });
      await tx.automationExecution.updateMany({ where: { id: execution.executionId, businessId: context.businessId, status: AutomationExecutionStatus.RUNNING }, data: { currentNodeId, leaseAt: new Date() } });
      return { state: "new" as const };
    });
    if (!stepState || stepState.state === "busy") { errorCode = "automation_execution_busy"; break; }
    if (stepState.state === "exhausted") { errorCode = "automation_step_attempts_exhausted"; break; }
    const isCondition = node.kind.startsWith("condition.");
    if (stepState.state !== "done" && isCondition) {
      if (node.kind === "condition.keyword") {
        branch = input.message.text.toLocaleLowerCase().includes(node.config.keyword.toLocaleLowerCase()) ? "true" : "false";
      } else if (node.kind === "condition.conversation_state") {
        const value = await withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
          const conversation = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId }, select: { assignedToUserId: true, autoReplyPaused: true } });
          if (!conversation) throw new Error("conversation_not_available");
          if (node.config.field === "assigned") return Boolean(conversation.assignedToUserId);
          if (node.config.field === "ai_paused") return conversation.autoReplyPaused;
          if (node.config.field === "lead_exists") return Boolean(await tx.lead.findFirst({ where: { businessId: context.businessId, conversationId: input.conversationId }, select: { id: true } }));
          return Boolean(await tx.bookingRequest.findFirst({ where: { businessId: context.businessId, conversationId: input.conversationId }, select: { id: true } }));
        });
        branch = value ? "true" : "false";
      } else if (node.kind === "condition.contact_has_tag") {
        const value = await withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
          const conversation = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId }, select: { contactId: true } });
          if (!conversation?.contactId) return false;
          return Boolean(await tx.contactTagAssignment.findFirst({ where: { businessId: context.businessId, contactId: conversation.contactId, tagId: node.config.tagId }, select: { id: true } }));
        });
        branch = value ? "true" : "false";
      } else if (node.kind === "condition.expression") {
        const evaluated = await withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
          const conversation = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: context.businessId, whatsappChannelId: context.channelId }, select: { contactId: true, customerName: true, customerPhone: true, assignedToUserId: true, autoReplyPaused: true, status: true, whatsappChannelId: true } });
          if (!conversation) throw new Error("conversation_not_available");
          const [business, lead, booking, tagRows] = await Promise.all([
            tx.business.findFirst({ where: { id: context.businessId, organizationId: context.organizationId }, select: { timezone: true, botSetting: { select: { autoReplyEnabled: true, openingHours: true } }, holidays: { where: { isActive: true }, select: { date: true, recursAnnually: true, isClosedAllDay: true, openTime: true, closeTime: true, isActive: true } } } }),
            tx.lead.findFirst({ where: { businessId: context.businessId, conversationId: input.conversationId }, orderBy: { updatedAt: "desc" }, select: { status: true } }),
            tx.bookingRequest.findFirst({ where: { businessId: context.businessId, conversationId: input.conversationId }, orderBy: { updatedAt: "desc" }, select: { status: true } }),
            conversation.contactId ? tx.contactTagAssignment.findMany({ where: { businessId: context.businessId, contactId: conversation.contactId }, select: { tag: { select: { name: true } } } }) : [],
          ]);
          const language = detectLanguageWithConfidence(input.message.text);
          const clock = getBusinessClock(business?.timezone, new Date());
          const operatingStatus = clock && business ? isBusinessOpen(business.botSetting?.openingHours, clock, business.holidays) : null;
          const values: ConditionContext = {
            customer_name: conversation.customerName, customer_phone_available: Boolean(conversation.customerPhone),
            contact_exists: Boolean(conversation.contactId), contact_has_tag: tagRows.length > 0, contact_tags: tagRows.map((row) => row.tag.name),
            lead_status: lead?.status ?? null, booking_status: booking?.status ?? null,
            ...(language.confidence !== null && language.confidence >= 0.75 && language.language ? { customer_language: language.language } : {}),
            ...(language.confidence !== null && language.confidence >= 0.75 ? { language_confidence: language.confidence } : {}),
            message_type: input.message.messageType,
            whatsapp_channel: Boolean(conversation.whatsappChannelId), conversation_assigned: Boolean(conversation.assignedToUserId),
            ai_enabled: business?.botSetting?.autoReplyEnabled ?? null,
            human_takeover: conversation.status === "NEEDS_HUMAN" || conversation.autoReplyPaused,
            ...(business ? { business_timezone: business.timezone } : {}),
            ...(clock ? { business_local_datetime: clock.localDateTime, business_local_date_time: clock.localDateTime, business_local_time: clock.localTime, business_day_of_week: clock.dayOfWeek } : {}),
            ...(operatingStatus !== null ? { business_operating_hours: operatingStatus, business_is_open: operatingStatus } : {}),
            ...aiConditionContext,
          };
          // Intent/model confidence and retrieval relevance are intentionally UNKNOWN here: they are not produced until an AI action runs.
          return evaluateConditionExpression(node.config.expression, values);
        });
        if (!evaluated) throw new Error("worker_tenant_context_unavailable");
        branch = evaluated.result ? "true" : "false";
        expressionTrace = evaluated.trace;
        expressionOutcome = evaluated.outcome;
      }
    }
    let result: unknown = node.kind === "trigger.incoming_message" ? { matched: true } : isCondition ? { branch, ...(expressionOutcome ? { outcome: expressionOutcome } : {}), ...(expressionTrace ? { evaluations: expressionTrace } : {}) } : {};
    if (stepState.state === "done" && stepState.summary && typeof stepState.summary === "object" && !Array.isArray(stepState.summary)) result = stepState.summary;
    if ((stepState.state === "new" || stepState.state === "resume") && node.kind !== "trigger.incoming_message" && !isCondition && node.kind !== "conversation.end") {
      try {
        result = await executeNodeAction(node, { ...input, businessName, context: candidate.context!, executionId: execution.executionId, cause: eventCause });
      } catch (error) {
        errorCode = error instanceof ContactServiceError && error.status === 404
          ? "contact_tag_not_found"
          : error instanceof Error && /^[a-z0-9_]{1,64}$/.test(error.message) ? error.message : "node_execution_failed";
      }
    } else if (stepState.state === "done" && isCondition) {
      const prior = stepState.summary && typeof stepState.summary === "object" && !Array.isArray(stepState.summary) ? stepState.summary as Record<string, unknown> : {};
      branch = prior.branch === "true" ? "true" : "false";
    }
    if (node.kind === "ai.reply" && result && typeof result === "object" && !Array.isArray(result)) {
      const confidence = (result as Record<string, unknown>).responseConfidence;
      if (typeof confidence === "number" && Number.isFinite(confidence) && confidence >= 0 && confidence <= 1) aiConditionContext.response_confidence = confidence;
    }
    if (errorCode) {
      await withWorkerChannelContext(input.phoneNumberId, async (tx) => {
        await tx.automationExecutionStep.updateMany({ where: { executionId: execution.executionId, nodeId: currentNodeId }, data: { status: AutomationStepStatus.FAILED, errorCode, completedAt: new Date() } });
      });
      break;
    }
    await withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
      const summary = result && typeof result === "object" && !Array.isArray(result)
        ? { ...(result as Record<string, unknown>), nodeLabel: node.label }
        : { nodeLabel: node.label };
      await tx.automationExecutionStep.updateMany({ where: { executionId: execution.executionId, nodeId: currentNodeId, status: AutomationStepStatus.RUNNING }, data: {
        status: AutomationStepStatus.SUCCEEDED, completedAt: new Date(), resultSummary: safeResult(summary),
      } });
      await tx.automationExecution.updateMany({ where: { id: execution.executionId, businessId: context.businessId, status: AutomationExecutionStatus.RUNNING }, data: { leaseAt: new Date() } });
    });
    if (node.kind === "conversation.end" || node.kind === "conversation.handover" || node.kind === "conversation.pause_ai") { terminal = true; break; }
    nodeId = nextWorkflowNode(definition, node.id, branch);
    branch = undefined;
  }
  if (!terminal && !errorCode && nodeId) errorCode = "workflow_step_limit_exceeded";
  if (errorCode === "automation_execution_busy") return { matched: true, status: "RUNNING", retryable: true };
  const retryable = Boolean(errorCode && !permanentExecutionErrors.has(errorCode) && execution.attempts < MAX_JOB_ATTEMPTS);
  const status = errorCode ? (retryable ? AutomationExecutionStatus.FAILED : AutomationExecutionStatus.DEAD_LETTER) : AutomationExecutionStatus.SUCCEEDED;
  await withWorkerChannelContext(input.phoneNumberId, async (tx, context) => {
    const updated = await tx.automationExecution.updateMany({ where: { id: execution.executionId, status: AutomationExecutionStatus.RUNNING }, data: {
      status, currentNodeId: null, completedAt: new Date(), errorCode: errorCode ?? null, leaseAt: null,
      retryAfter: retryable ? new Date(Date.now() + retryDelayMs(execution.attempts)) : null,
    } });
    if (updated.count && (execution.attempts > 1 || status === AutomationExecutionStatus.DEAD_LETTER)) await tx.workflowRecoveryEvent.create({ data: { organizationId: context.organizationId, businessId: context.businessId, executionId: execution.executionId, type: status === AutomationExecutionStatus.SUCCEEDED ? "RECOVERED" : status === AutomationExecutionStatus.DEAD_LETTER ? "DEAD_LETTERED" : "RETRY_FAILED", attempt: execution.attempts, errorCode: errorCode ?? null } });
    if (updated.count && errorCode && input.conversationId) await createDomainEventNotifications(tx, { organizationId: context.organizationId, businessId: context.businessId,
      conversationId: input.conversationId, eventKey: execution.attempts > 1 || status === AutomationExecutionStatus.DEAD_LETTER ? `workflow-repeated-failure:${execution.executionId}` : `workflow-failed:${execution.executionId}`,
      type: "WORKFLOW_FAILED", title: status === AutomationExecutionStatus.DEAD_LETTER ? "Workflow failed repeatedly" : "Workflow execution failed",
      body: "A workflow execution stopped. Review its execution timeline for details.", href: "/automations/history",
      automationExecutionId: execution.executionId });
  });
  return { matched: true, status, retryable };
}
