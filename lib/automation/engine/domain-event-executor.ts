import { createHash } from "node:crypto";
import { AutomationExecutionStatus, AutomationStepStatus, DomainEventSourceKind, Prisma } from "@/generated/prisma/client";
import { evaluateConditionExpression, type ConditionContext } from "@/lib/automation/conditions";
import { type DomainEventCause, parseDomainEventPayload } from "@/lib/automation/events/domain-event-schema";
import { detectDomainEventLoop, DOMAIN_EVENT_LIMITS } from "@/lib/automation/events/loop-guard";
import { nextWorkflowNode, validateWorkflowDefinition, type WorkflowDefinition, type WorkflowNode } from "@/lib/automation/schemas/workflow.schema";
import { withWorkerDomainEventContext, type DomainEventWorkerLease } from "@/lib/database/worker-tenant-context";
import { executeBookingCreateRequestNode } from "@/lib/booking/workflow-booking-node";
import { executeSendTemplateNode, WorkflowTemplateNodeError } from "@/lib/whatsapp/workflow-template-node";
import { updateBookingRequestForConversation, updateLeadForConversation, upsertLeadForConversation } from "@/lib/services/crm-service";
import { changeContactTag, ContactServiceError } from "@/lib/services/contact-service";
import { assignConversationForAutomation, createConversationNote, ConversationAccessError, recordConversationStatusEvents } from "@/lib/services/conversation-service";
import { createDomainEventNotifications } from "@/lib/services/notification-service";
import { enqueueOutboundMessage } from "@/lib/queue/outbound-outbox";
import { MAX_JOB_ATTEMPTS, retryDelayMs } from "@/lib/queue/retry-policy";

type DomainCandidate = { id: string; name: string; activeVersion: number; versionId: string; definition: WorkflowDefinition; priority: number };
type ExecutionResult = { status: "SUCCEEDED" | "FAILED" | "LOOP_DETECTED" | "RUNNING" | "SKIPPED"; errorCode?: string };
const permanentErrors = new Set(["workflow_loop_detected", "workflow_step_limit_exceeded", "workflow_node_missing", "event_conversation_unavailable", "event_contact_unavailable", "event_ai_reply_requires_customer_message", "contact_tag_not_found", "invalid_automation_assignee"]);

function objectValue(value: Prisma.JsonValue | null): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function eventPayload(event: { eventType: string; payload: Prisma.JsonValue }) {
  return parseDomainEventPayload(event.eventType as never, event.payload) as Record<string, unknown>;
}

async function loadEventSituation(tx: Parameters<Parameters<typeof withWorkerDomainEventContext>[1]>[0], context: { organizationId: string; businessId: string }, event: Parameters<Parameters<typeof withWorkerDomainEventContext>[1]>[2]) {
  const payload = eventPayload(event);
  const conversationId = event.conversationId ?? (typeof payload.conversationId === "string" ? payload.conversationId : null);
  const conversation = conversationId ? await tx.conversation.findFirst({ where: { id: conversationId, businessId: context.businessId }, select: {
    id: true, status: true, statusRevision: true, contactId: true, customerName: true, customerPhone: true,
    assignedToUserId: true, autoReplyPaused: true, whatsappChannelId: true,
  } }) : null;
  const contactId = (typeof payload.contactId === "string" ? payload.contactId : null) ?? conversation?.contactId ?? (event.eventType === "CONTACT_CREATED" ? event.sourceId : null);
  const [contact, tags, lead, booking, channel] = await Promise.all([
    contactId ? tx.contact.findFirst({ where: { id: contactId, businessId: context.businessId }, select: { id: true, name: true, phone: true } }) : null,
    contactId ? tx.contactTagAssignment.findMany({ where: { businessId: context.businessId, contactId }, select: { tag: { select: { name: true } } } }) : [],
    conversationId ? tx.lead.findFirst({ where: { businessId: context.businessId, conversationId }, orderBy: { updatedAt: "desc" }, select: { status: true, serviceNeeded: true } }) : null,
    conversationId ? tx.bookingRequest.findFirst({ where: { businessId: context.businessId, conversationId }, orderBy: { updatedAt: "desc" }, select: { status: true, preferredDateText: true, serviceRequested: true } }) : null,
    conversation?.whatsappChannelId ? tx.whatsAppChannel.findFirst({ where: { id: conversation.whatsappChannelId, businessId: context.businessId }, select: { phoneNumberId: true, connectionStatus: true } }) : null,
  ]);
  const values: ConditionContext = {
    domain_event_type: event.eventType,
    domain_event_source: event.sourceKind,
    domain_event_source_type: event.sourceType,
    ...(contact ? { contact_exists: true, customer_name: contact.name ?? null, customer_phone_available: Boolean(contact.phone), contact_has_tag: tags.length > 0, contact_tags: tags.map((item) => item.tag.name) } : { contact_exists: false, contact_has_tag: false, contact_tags: [] }),
    ...(conversation ? { conversation_status: conversation.status, conversation_assigned: Boolean(conversation.assignedToUserId), human_takeover: conversation.status === "NEEDS_HUMAN" || conversation.autoReplyPaused, whatsapp_channel: Boolean(channel), message_type: "domain_event" } : {}),
    ...(lead ? { lead_status: lead.status, lead_category: lead.serviceNeeded ?? null } : {}),
    ...(booking ? { booking_status: booking.status, booking_date: booking.preferredDateText ?? null, booking_service: booking.serviceRequested ?? null } : {}),
  };
  return { payload, conversationId, conversation, contact, channel, values };
}

async function notifyEventWorkflow(tx: Parameters<Parameters<typeof withWorkerDomainEventContext>[1]>[0], context: { organizationId: string; businessId: string }, input: {
  executionId: string; nodeId: string; conversationId: string | null; title: string; body: string; audience: "OWNERS_ADMINS" | "ALL_MEMBERS";
}) {
  const members = await tx.organizationMember.findMany({ where: { organizationId: context.organizationId, ...(input.audience === "OWNERS_ADMINS" ? { role: { in: ["OWNER", "ADMIN"] as const } } : {}) }, select: { userId: true } });
  const result = await tx.businessNotification.createMany({
    data: members.map(({ userId }) => ({
      organizationId: context.organizationId, businessId: context.businessId, recipientUserId: userId,
      conversationId: input.conversationId, type: "WORKFLOW_ALERT" as const, title: input.title.slice(0, 160), body: input.body.slice(0, 500),
      href: input.conversationId ? `/conversations/${input.conversationId}` : "/automations/history",
      idempotencyKey: `domain-workflow-notification:${input.executionId}:${input.nodeId}:${userId}`,
      automationExecutionId: input.executionId, automationNodeId: input.nodeId,
    })), skipDuplicates: true,
  });
  return { notificationCreated: result.count, recipients: members.length };
}

async function executeEventAction(lease: DomainEventWorkerLease, executionId: string, workflow: DomainCandidate, node: WorkflowNode, cause: DomainEventCause) {
  return withWorkerDomainEventContext(lease, async (tx, context, event) => {
    const situation = await loadEventSituation(tx, context, event);
    const conversationId = situation.conversationId;
    if (node.kind === "conversation.end") return { ended: true };
    if (node.kind === "conversation.notify_team") return notifyEventWorkflow(tx, context, { executionId, nodeId: node.id, conversationId, title: node.config.title, body: node.config.body, audience: node.config.audience });
    if (node.kind === "conversation.internal_note") {
      if (!conversationId) throw new Error("event_conversation_unavailable");
      const result = await createConversationNote(tx, { businessId: context.businessId, conversationId, content: node.config.content,
        source: "AUTOMATION", idempotencyKey: `automation-note:${executionId}:${node.id}`, automationExecutionId: executionId, automationNodeId: node.id });
      return { noteCreated: true, noteId: result.note.id, duplicate: result.duplicate };
    }
    if (node.kind === "crm.add_contact_tag" || node.kind === "crm.remove_contact_tag") {
      const contactId = situation.contact?.id;
      if (!contactId) throw new Error("event_contact_unavailable");
      const changed = await changeContactTag(tx, context, { contactId, tagId: node.config.tagId, add: node.kind === "crm.add_contact_tag", cause });
      return { updated: changed.changed, action: node.kind === "crm.add_contact_tag" ? "contact_tag_added" : "contact_tag_removed", tagId: changed.tagId };
    }
    if (node.kind === "crm.capture_lead") {
      if (!conversationId || !situation.conversation) throw new Error("event_conversation_unavailable");
      const lead = await upsertLeadForConversation(tx, context, { conversationId, customerPhone: situation.conversation.customerPhone,
        leadData: { name: situation.conversation.customerName, phone: situation.conversation.customerPhone, serviceNeeded: node.config.serviceNeeded }, cause });
      return { recordType: "lead", leadId: lead.id, createdOrUpdated: true };
    }
    if (node.kind === "crm.update_lead") {
      if (!conversationId) throw new Error("event_conversation_unavailable");
      const lead = await updateLeadForConversation(tx, context, conversationId, node.config);
      if (!lead) throw new Error("lead_not_found");
      return { recordType: "lead", leadId: lead.id, updated: true };
    }
    if (node.kind === "whatsapp.send_template") {
      if (!conversationId || !situation.conversation?.whatsappChannelId) throw new Error("event_conversation_unavailable");
      try {
        return await executeSendTemplateNode(tx, context, {
          channelId: situation.conversation.whatsappChannelId,
          conversationId,
          customerName: situation.conversation.customerName,
          customerPhone: situation.conversation.customerPhone,
          executionId,
          nodeId: node.id,
          config: node.config,
        });
      } catch (error) {
        if (error instanceof WorkflowTemplateNodeError) throw new Error(`template_ineligible:${error.reason}`);
        throw error;
      }
    }
    if (node.kind === "booking.create_request") {
      if (!conversationId || !situation.conversation) throw new Error("event_conversation_unavailable");
      return executeBookingCreateRequestNode(tx, context, {
        conversationId,
        customerName: situation.conversation.customerName,
        customerPhone: situation.conversation.customerPhone,
        config: node.config,
        cause,
      });
    }
    if (node.kind === "booking.update_request") {
      if (!conversationId) throw new Error("event_conversation_unavailable");
      const booking = await updateBookingRequestForConversation(tx, context, conversationId, node.config);
      if (!booking) throw new Error("booking_request_not_found");
      return { recordType: "booking_request", bookingId: booking.id, updated: true, appointmentConfirmed: false };
    }
    if (node.kind === "conversation.assign_agent") {
      if (!conversationId) throw new Error("event_conversation_unavailable");
      const assignment = await assignConversationForAutomation(tx, { businessId: context.businessId, organizationId: context.organizationId, ...(situation.conversation?.whatsappChannelId ? { channelId: situation.conversation.whatsappChannelId } : {}), conversationId, agentUserId: node.config.agentUserId, executionId, nodeId: node.id, cause });
      return { assigned: assignment.changed, assignedToUserId: assignment.assignedToUserId };
    }
    if (node.kind === "conversation.handover" || node.kind === "conversation.pause_ai") {
      if (!conversationId || !situation.conversation) throw new Error("event_conversation_unavailable");
      const current = situation.conversation;
      const status = node.kind === "conversation.handover" ? "NEEDS_HUMAN" : current.status;
      const changed = status !== current.status;
      const updated = await tx.conversation.updateMany({ where: { id: conversationId, businessId: context.businessId, status: current.status, statusRevision: current.statusRevision },
        data: { status, autoReplyPaused: true, ...(changed ? { statusRevision: { increment: 1 } } : {}) } });
      if (!updated.count) throw new Error("conversation_state_changed");
      if (changed) {
        const revision = await tx.conversation.findFirstOrThrow({ where: { id: conversationId, businessId: context.businessId }, select: { statusRevision: true } });
        await recordConversationStatusEvents(tx, context, { conversationId, previousStatus: current.status, status, revision: revision.statusRevision, sourceKind: DomainEventSourceKind.WORKFLOW, cause, handoverReason: "workflow" });
      }
      if (node.kind === "conversation.handover") await createDomainEventNotifications(tx, { organizationId: context.organizationId, businessId: context.businessId, conversationId,
        eventKey: `domain-handover:${executionId}:${node.id}`, type: "HUMAN_SUPPORT_REQUESTED", title: "Human assistance requested", body: "A workflow handed this conversation to your team.", href: `/conversations/${conversationId}` });
      return { handover: node.kind === "conversation.handover", paused: true, status };
    }
    if (node.kind === "whatsapp.send_text") {
      if (!conversationId || !situation.conversation || !situation.channel?.phoneNumberId) throw new Error("event_conversation_unavailable");
      if (situation.conversation.autoReplyPaused) throw new Error("conversation_not_available");
      const businessName = (await tx.business.findUnique({ where: { id: context.businessId }, select: { name: true } }))?.name ?? "the business";
      const text = node.config.text.replace(/\{\{(businessName|customerName|message)\}\}/g, (_match, key: string) => ({ businessName, customerName: situation.conversation?.customerName ?? "", message: event.eventType }[key as "businessName" | "customerName" | "message"])).trim();
      if (!text) throw new Error("empty_automation_reply");
      const idempotencyKey = `automation:${executionId}:${node.id}`;
      const prior = await tx.outboundMessageJob.findUnique({ where: { idempotencyKey }, select: { id: true, status: true } });
      if (prior) return { queued: prior.status !== "AMBIGUOUS", recovered: true, ambiguous: prior.status === "AMBIGUOUS" };
      const message = await tx.message.create({ data: { businessId: context.businessId, conversationId, whatsappChannelId: situation.conversation.whatsappChannelId,
        direction: "OUTBOUND", role: "ASSISTANT", messageType: "text", content: text.slice(0, 4096), deliveryStatus: "PENDING",
        metadata: { automationExecutionId: executionId, automationNodeId: node.id, sourceDomainEventId: event.eventId } } });
      await enqueueOutboundMessage(tx, { organizationId: context.organizationId, businessId: context.businessId, channelId: situation.conversation.whatsappChannelId!,
        conversationId, messageId: message.id, idempotencyKey });
      return { queued: true };
    }
    if (node.kind === "ai.reply") throw new Error("event_ai_reply_requires_customer_message");
    return {};
  });
}

async function markLoopDetected(lease: DomainEventWorkerLease, executionId: string, workflow: DomainCandidate, eventId: string, reason: string) {
  const reasonText = reason.slice(0, 180);
  await withWorkerDomainEventContext(lease, async (tx, context, event) => {
    const now = new Date();
    const trigger = workflow.definition.nodes.find((node) => node.kind === "trigger.domain_event");
    if (trigger) await tx.automationExecutionStep.createMany({ data: [{ executionId, nodeId: trigger.id, status: "FAILED", errorCode: "workflow_loop_detected", startedAt: now, completedAt: now, resultSummary: { nodeLabel: trigger.label, loopDetected: true, reason: reasonText } }], skipDuplicates: true });
    await tx.workflowRecoveryEvent.create({ data: { organizationId: context.organizationId, businessId: context.businessId, executionId, type: "LOOP_DETECTED", attempt: 1, errorCode: "workflow_loop_detected" } });
    await createDomainEventNotifications(tx, { organizationId: context.organizationId, businessId: context.businessId, conversationId: event.conversationId,
      eventKey: `workflow-loop:${executionId}`, type: "WORKFLOW_FAILED", title: "Workflow loop stopped",
      body: "A repeated workflow chain was stopped before it could continue. Review the execution history.", href: "/automations/history", automationExecutionId: executionId });
  });
}

async function createOrLoadDomainExecution(lease: DomainEventWorkerLease, workflow: DomainCandidate): Promise<{ executionId: string; status: string; attempts: number; retryAfter: Date | null; blockedReason: string | null } | null> {
  return withWorkerDomainEventContext(lease, async (tx, context, event) => {
    await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${event.correlationId}, 0))`);
    const idempotencyKey = createHash("sha256").update(`${workflow.id}:${workflow.versionId}:${event.eventId}`).digest("hex");
    const existing = await tx.automationExecution.findUnique({ where: { idempotencyKey }, select: { id: true, status: true, attempts: true, retryAfter: true } });
    if (existing) return { executionId: existing.id, status: existing.status, attempts: existing.attempts, retryAfter: existing.retryAfter, blockedReason: null };
    const [originCount, workflowCount] = await Promise.all([
      tx.automationExecution.count({ where: { organizationId: context.organizationId, businessId: context.businessId, correlationId: event.correlationId } }),
      tx.automationExecution.count({ where: { organizationId: context.organizationId, businessId: context.businessId, correlationId: event.correlationId, workflowId: workflow.id } }),
    ]);
    const blockedReason = detectDomainEventLoop({ workflowId: workflow.id, workflowPath: event.workflowPath, workflowDepth: event.workflowDepth,
      transitionCount: event.transitionCount, originExecutionCount: originCount, workflowExecutionCount: workflowCount });
    const execution = await tx.automationExecution.create({ data: {
      organizationId: context.organizationId, businessId: context.businessId, workflowId: workflow.id, workflowVersionId: workflow.versionId,
      conversationId: event.conversationId, triggerEventId: event.eventId, domainEventId: event.id, eventType: event.eventType,
      sourceType: event.sourceType, sourceId: event.sourceId, correlationId: event.correlationId, causationId: event.causationId,
      originWorkflowId: event.originWorkflowId, originExecutionId: event.originExecutionId, workflowDepth: event.workflowDepth,
      idempotencyKey, status: blockedReason ? AutomationExecutionStatus.LOOP_DETECTED : AutomationExecutionStatus.RUNNING,
      ...(blockedReason ? { errorCode: "workflow_loop_detected", completedAt: new Date(), leaseAt: null } : {}),
    } });
    return { executionId: execution.id, status: execution.status, attempts: execution.attempts, retryAfter: execution.retryAfter, blockedReason };
  });
}

async function persistStepStart(lease: DomainEventWorkerLease, executionId: string, node: WorkflowNode) {
  return withWorkerDomainEventContext(lease, async (tx, context) => {
    const prior = await tx.automationExecutionStep.findUnique({ where: { executionId_nodeId: { executionId, nodeId: node.id } } });
    if (prior?.status === AutomationStepStatus.SUCCEEDED) return { state: "done" as const, summary: prior.resultSummary };
    if (prior?.status === AutomationStepStatus.FAILED && prior.attempts >= MAX_JOB_ATTEMPTS) return { state: "exhausted" as const };
    if (prior) {
      const changed = await tx.automationExecutionStep.updateMany({ where: { id: prior.id, status: { in: ["RUNNING", "FAILED"] } }, data: { status: "RUNNING", attempts: { increment: 1 }, startedAt: new Date(), completedAt: null, errorCode: null } });
      if (!changed.count) return { state: "busy" as const };
    } else await tx.automationExecutionStep.create({ data: { executionId, nodeId: node.id, status: "RUNNING", startedAt: new Date() } });
    await tx.automationExecution.updateMany({ where: { id: executionId, businessId: context.businessId, status: "RUNNING" }, data: { currentNodeId: node.id, leaseAt: new Date() } });
    return { state: prior ? "resume" as const : "new" as const };
  });
}

async function persistStepResult(lease: DomainEventWorkerLease, executionId: string, node: WorkflowNode, result: unknown, errorCode?: string) {
  await withWorkerDomainEventContext(lease, async (tx, context) => {
    const summary = result && typeof result === "object" && !Array.isArray(result) ? { ...(result as Record<string, unknown>), nodeLabel: node.label } : { nodeLabel: node.label };
    await tx.automationExecutionStep.updateMany({ where: { executionId, nodeId: node.id, status: "RUNNING" }, data: {
      status: errorCode ? "FAILED" : "SUCCEEDED", completedAt: new Date(), errorCode: errorCode ?? null,
      resultSummary: summary as Prisma.InputJsonValue,
    } });
    await tx.automationExecution.updateMany({ where: { id: executionId, businessId: context.businessId, status: "RUNNING" }, data: { leaseAt: new Date() } });
  });
}

async function finishDomainExecution(lease: DomainEventWorkerLease, executionId: string, attempts: number, errorCode?: string) {
  return withWorkerDomainEventContext(lease, async (tx, context, event) => {
    const retryable = Boolean(errorCode && !permanentErrors.has(errorCode) && attempts < MAX_JOB_ATTEMPTS);
    const status = errorCode ? retryable ? AutomationExecutionStatus.FAILED : AutomationExecutionStatus.DEAD_LETTER : AutomationExecutionStatus.SUCCEEDED;
    const updated = await tx.automationExecution.updateMany({ where: { id: executionId, status: AutomationExecutionStatus.RUNNING }, data: {
      status, completedAt: new Date(), currentNodeId: null, errorCode: errorCode ?? null, leaseAt: null,
      retryAfter: retryable ? new Date(Date.now() + retryDelayMs(attempts)) : null,
    } });
    if (updated.count && status !== AutomationExecutionStatus.SUCCEEDED) {
      await tx.workflowRecoveryEvent.create({ data: { organizationId: context.organizationId, businessId: context.businessId, executionId, type: status === AutomationExecutionStatus.DEAD_LETTER ? "DEAD_LETTERED" : "RETRY_FAILED", attempt: attempts, errorCode } });
      if (event.conversationId) await createDomainEventNotifications(tx, { organizationId: context.organizationId, businessId: context.businessId, conversationId: event.conversationId,
        eventKey: `domain-workflow-failed:${executionId}:${attempts}`, type: "WORKFLOW_FAILED", title: "Workflow execution failed",
        body: "A domain event workflow stopped. Review its execution timeline for details.", href: "/automations/history", automationExecutionId: executionId });
    }
    return { status, retryable };
  });
}

async function runDomainWorkflow(lease: DomainEventWorkerLease, workflow: DomainCandidate, execution: { executionId: string; attempts: number }) {
  const event = await withWorkerDomainEventContext(lease, (_tx, _context, current) => Promise.resolve(current));
  if (!event) return { status: "SKIPPED" } as ExecutionResult;
  const definition = workflow.definition;
  const trigger = definition.nodes.find((node) => node.kind === "trigger.domain_event");
  if (!trigger) return { status: "SKIPPED" } as ExecutionResult;
  const cause: DomainEventCause = { eventId: event.eventId, correlationId: event.correlationId, workflowId: workflow.id, executionId: execution.executionId,
    depth: event.workflowDepth, workflowPath: event.workflowPath, transitionCount: event.transitionCount };
  let currentId: string | undefined = trigger.id;
  let branch: "true" | "false" | undefined;
  let errorCode: string | undefined;
  let terminal = false;
  const visited = new Set<string>();
  for (let count = 0; currentId && count < DOMAIN_EVENT_LIMITS.maximumActionsPerExecution; count += 1) {
    if (visited.has(currentId)) { errorCode = "workflow_cycle_detected"; break; }
    visited.add(currentId);
    const node = definition.nodes.find((candidate) => candidate.id === currentId);
    if (!node) { errorCode = "workflow_node_missing"; break; }
    const stepState = await persistStepStart(lease, execution.executionId, node);
    if (!stepState || stepState.state === "busy") { errorCode = "automation_execution_busy"; break; }
    if (stepState.state === "exhausted") { errorCode = "automation_step_attempts_exhausted"; break; }
    let result: unknown = stepState.state === "done" ? stepState.summary : {};
    if (stepState.state !== "done") {
      try {
        if (node.kind === "condition.keyword") {
          const raw = await withWorkerDomainEventContext(lease, (_tx, _context, current) => Promise.resolve(`${current.eventType} ${JSON.stringify(current.payload)}`));
          branch = raw?.toLocaleLowerCase().includes(node.config.keyword.toLocaleLowerCase()) ? "true" : "false";
          result = { branch, matched: branch === "true" };
        } else if (node.kind === "condition.expression") {
          const evaluated = await withWorkerDomainEventContext(lease, async (tx, context, current) => {
            const situation = await loadEventSituation(tx, context, current);
            return evaluateConditionExpression(node.config.expression, situation.values);
          });
          if (!evaluated) throw new Error("domain_event_lease_lost");
          branch = evaluated.result ? "true" : "false";
          result = { branch, outcome: evaluated.outcome, evaluations: evaluated.trace };
        } else if (node.kind === "condition.conversation_state") {
          const state = await withWorkerDomainEventContext(lease, async (tx, context, current) => {
            const situation = await loadEventSituation(tx, context, current);
            if (!situation.conversation) return false;
            if (node.config.field === "assigned") return Boolean(situation.conversation.assignedToUserId);
            if (node.config.field === "ai_paused") return situation.conversation.autoReplyPaused;
            if (node.config.field === "lead_exists") return Boolean(situation.payload.leadId || await tx.lead.findFirst({ where: { businessId: context.businessId, conversationId: situation.conversation.id }, select: { id: true } }));
            return Boolean(situation.payload.bookingRequestId || await tx.bookingRequest.findFirst({ where: { businessId: context.businessId, conversationId: situation.conversation.id }, select: { id: true } }));
          });
          branch = state ? "true" : "false";
          result = { branch };
        } else if (node.kind === "condition.contact_has_tag") {
          const hasTag = await withWorkerDomainEventContext(lease, async (tx, context, current) => {
            const situation = await loadEventSituation(tx, context, current);
            return Boolean(situation.contact && await tx.contactTagAssignment.findFirst({ where: { businessId: context.businessId, contactId: situation.contact.id, tagId: node.config.tagId }, select: { id: true } }));
          });
          branch = hasTag ? "true" : "false";
          result = { branch };
        } else if (node.kind === "trigger.domain_event") result = { matched: true, eventType: event.eventType, eventId: event.eventId, correlationId: event.correlationId };
        else if (node.kind.startsWith("condition.")) { branch = "false"; result = { branch, unknown: true }; }
        else if (node.kind === "conversation.end") { result = { ended: true }; terminal = true; }
        else {
          const action = await executeEventAction(lease, execution.executionId, workflow, node, cause);
          if (!action) throw new Error("domain_event_lease_lost");
          result = action;
        }
      } catch (error) {
        errorCode = error instanceof ContactServiceError && error.status === 404 ? "contact_tag_not_found"
          : error instanceof ConversationAccessError && error.status === 422 ? "invalid_automation_assignee"
          : error instanceof Error && /^[a-z0-9_]{1,64}$/.test(error.message) ? error.message : "node_execution_failed";
      }
    } else if (node.kind.startsWith("condition.")) {
      const summary = objectValue(stepState.summary as Prisma.JsonValue | null);
      branch = summary.branch === "true" ? "true" : "false";
      result = summary;
    }
    if (errorCode) { await persistStepResult(lease, execution.executionId, node, {}, errorCode); break; }
    await persistStepResult(lease, execution.executionId, node, result);
    if (terminal || node.kind === "conversation.handover" || node.kind === "conversation.pause_ai") break;
    currentId = nextWorkflowNode(definition, node.id, branch);
    branch = undefined;
  }
  if (currentId && !terminal && !errorCode && visited.size >= DOMAIN_EVENT_LIMITS.maximumActionsPerExecution) errorCode = "workflow_step_limit_exceeded";
  if (errorCode === "automation_execution_busy") return { status: "RUNNING", errorCode } as ExecutionResult;
  const result = await finishDomainExecution(lease, execution.executionId, execution.attempts, errorCode);
  return { status: result?.status ?? "FAILED", ...(errorCode ? { errorCode } : {}) } as ExecutionResult;
}

async function dispatchOneDomainEvent(lease: DomainEventWorkerLease) {
  const candidates = await withWorkerDomainEventContext(lease, async (tx, context, event) => {
    parseDomainEventPayload(event.eventType, event.payload);
    const workflows = await tx.automationWorkflow.findMany({ where: { organizationId: context.organizationId, businessId: context.businessId, status: "ACTIVE", activeVersion: { not: null }, activeVersionRecord: { isNot: null } },
      include: { activeVersionRecord: { select: { id: true, version: true, definition: true } } }, orderBy: [{ priority: "asc" }, { createdAt: "asc" }, { id: "asc" }] });
    const matched: DomainCandidate[] = [];
    for (const workflow of workflows) {
      const parsed = validateWorkflowDefinition(workflow.activeVersionRecord?.definition);
      if (!parsed.definition || parsed.issues.length) continue;
      const trigger = parsed.definition.nodes.find((node) => node.kind === "trigger.domain_event");
      if (trigger?.config.eventType === event.eventType && workflow.activeVersionRecord && workflow.activeVersion !== null) matched.push({ id: workflow.id, name: workflow.name, activeVersion: workflow.activeVersion, versionId: workflow.activeVersionRecord.id, definition: parsed.definition, priority: workflow.priority });
    }
    return matched;
  });
  if (!candidates) return { processed: false, failed: false };
  let failed = false;
  for (const workflow of candidates) {
    const execution = await createOrLoadDomainExecution(lease, workflow);
    if (!execution) { failed = true; continue; }
    if (execution.blockedReason) {
      await markLoopDetected(lease, execution.executionId, workflow, lease.eventId, execution.blockedReason);
      continue;
    }
    if (execution.status === AutomationExecutionStatus.LOOP_DETECTED) continue;
    if (execution.status === AutomationExecutionStatus.SUCCEEDED || execution.status === AutomationExecutionStatus.DEAD_LETTER || execution.status === AutomationExecutionStatus.SKIPPED) continue;
    if (execution.status === AutomationExecutionStatus.FAILED && (execution.attempts >= MAX_JOB_ATTEMPTS || (execution.retryAfter && execution.retryAfter > new Date()))) continue;
    if (execution.status === AutomationExecutionStatus.FAILED) {
      const claimed = await withWorkerDomainEventContext(lease, async (tx, context) => tx.automationExecution.updateMany({ where: { id: execution.executionId, businessId: context.businessId, status: "FAILED", attempts: execution.attempts }, data: { status: "RUNNING", attempts: { increment: 1 }, completedAt: null, errorCode: null, leaseAt: new Date(), retryAfter: null } }));
      if (!claimed?.count) { failed = true; continue; }
      await withWorkerDomainEventContext(lease, async (tx, context) => tx.workflowRecoveryEvent.create({ data: { organizationId: context.organizationId, businessId: context.businessId, executionId: execution.executionId, type: "AUTOMATIC_RETRY_CLAIMED", attempt: execution.attempts + 1, errorCode: "domain_event_retry" } }));
    }
    const result = await runDomainWorkflow(lease, workflow, { executionId: execution.executionId, attempts: execution.attempts + (execution.status === AutomationExecutionStatus.FAILED ? 1 : 0) });
    if (result.status === "FAILED" || result.status === "RUNNING") failed = true;
  }
  await withWorkerDomainEventContext(lease, async (tx, _context, event) => {
    await tx.domainEvent.updateMany({ where: { eventId: event.eventId, status: "PROCESSING", lockedAt: lease.lockedAt }, data: failed
      ? { status: "FAILED", lockedAt: null, availableAt: new Date(Date.now() + retryDelayMs(event.attempts)), lastErrorCode: "domain_event_workflow_retry" }
      : { status: "PROCESSED", lockedAt: null, processedAt: new Date(), lastErrorCode: null } });
  });
  return { processed: !failed, failed };
}

export async function claimDomainEvents(limit = 10): Promise<DomainEventWorkerLease[]> {
  const bounded = Math.max(1, Math.min(50, Math.trunc(limit)));
  return (await import("@/lib/database/worker-db")).workerPrisma.$queryRaw<DomainEventWorkerLease[]>(Prisma.sql`SELECT event_id AS "eventId", locked_at AS "lockedAt", organization_id AS "organizationId", business_id AS "businessId" FROM public.claim_domain_events(${bounded})`);
}

export async function processClaimedDomainEvent(lease: DomainEventWorkerLease) {
  try { return await dispatchOneDomainEvent(lease); }
  catch {
    await withWorkerDomainEventContext(lease, async (tx, _context, event) => tx.domainEvent.updateMany({ where: { eventId: event.eventId, status: "PROCESSING", lockedAt: lease.lockedAt }, data: {
      status: "FAILED", lockedAt: null, availableAt: new Date(Date.now() + retryDelayMs(event.attempts)), lastErrorCode: "domain_event_processing_failed",
    } }));
    return { processed: false, failed: true };
  }
}

export async function processDomainEventBatch(limit = 10) {
  const events = await claimDomainEvents(limit);
  const results = [];
  for (const event of events) results.push({ eventId: event.eventId, ...(await processClaimedDomainEvent(event)) });
  return { claimed: events.length, results };
}
