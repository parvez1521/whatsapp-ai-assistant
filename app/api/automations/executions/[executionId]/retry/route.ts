import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { createTenantAuditLog } from "@/lib/services/audit-service";
import { JOB_LEASE_MS, MAX_JOB_ATTEMPTS } from "@/lib/queue/retry-policy";

const permanent = new Set(["conversation_not_available", "lead_not_found", "booking_request_not_found", "contact_tag_not_found", "invalid_automation_assignee", "empty_automation_reply", "workflow_cycle_detected", "workflow_node_missing", "workflow_step_limit_exceeded", "automation_step_attempts_exhausted"]);

export async function POST(_request: Request, { params }: { params: Promise<{ executionId: string }> }) {
  const { executionId } = await params;
  const result = await withApiTenantContext("manageAutomations", async (tx, context) => {
    const execution = await tx.automationExecution.findFirst({
      where: { id: executionId, organizationId: context.organizationId, businessId: context.businessId },
      include: { workflow: { select: { id: true, status: true, activeVersion: true } }, workflowVersion: { select: { version: true } }, steps: { where: { status: "FAILED" }, select: { attempts: true, errorCode: true } } },
    });
    if (!execution) return { ok: false as const, reason: "Execution not found." };
    if (execution.status !== "FAILED") return { ok: false as const, reason: "Only failed executions can be retried." };
    if (execution.workflow.status !== "ACTIVE" || execution.workflow.activeVersion !== execution.workflowVersion.version) return { ok: false as const, reason: "The original workflow version is no longer active." };
    if (execution.attempts >= MAX_JOB_ATTEMPTS || execution.steps.some((step) => step.attempts >= MAX_JOB_ATTEMPTS)) return { ok: false as const, reason: "Retry limit reached." };
    if (permanent.has(execution.errorCode ?? "") || execution.steps.some((step) => permanent.has(step.errorCode ?? ""))) return { ok: false as const, reason: "This failure is permanent and cannot be retried." };
    if (!execution.conversationId) return { ok: false as const, reason: "This execution has no associated conversation." };
    const conversation = await tx.conversation.findFirst({ where: { id: execution.conversationId, businessId: context.businessId }, select: { id: true, customerPhone: true, customerName: true, autoReplyPaused: true, whatsappChannel: { select: { phoneNumberId: true } } } });
    if (!conversation?.whatsappChannel?.phoneNumberId || conversation.autoReplyPaused) return { ok: false as const, reason: "The conversation is unavailable or human takeover is active." };
    const ambiguous = await tx.outboundMessageJob.findFirst({ where: { businessId: context.businessId, idempotencyKey: { startsWith: `automation:${execution.id}:` }, status: "AMBIGUOUS" }, select: { id: true } });
    if (ambiguous) return { ok: false as const, reason: "An outbound WhatsApp send is ambiguous and must be reconciled before workflow retry." };
    const inbound = await tx.message.findFirst({ where: { businessId: context.businessId, conversationId: conversation.id, direction: "INBOUND", channelMessageId: execution.triggerEventId }, select: { channelMessageId: true, messageType: true, content: true, providerTimestamp: true } });
    if (!inbound?.channelMessageId) return { ok: false as const, reason: "The original inbound event is unavailable." };
    const changed = await tx.automationExecution.updateMany({ where: { id: execution.id, businessId: context.businessId, status: "FAILED", attempts: execution.attempts }, data: {
      status: "RUNNING", completedAt: null, errorCode: null, leaseAt: new Date(Date.now() - JOB_LEASE_MS - 1), retryAfter: null,
    } });
    if (!changed.count) return { ok: false as const, reason: "Another retry or recovery already claimed this execution." };
    await createTenantAuditLog(tx, { action: "automation.execution.retry", businessId: context.businessId, entityType: "automation_execution", entityId: execution.id, userId: context.userId, payload: { priorAttempt: execution.attempts, workflowVersion: execution.workflowVersion.version } });
    await tx.workflowRecoveryEvent.create({ data: { organizationId: context.organizationId, businessId: context.businessId, executionId: execution.id, actorUserId: context.userId, type: "MANUAL_RETRY", attempt: execution.attempts + 1 } });
    return { ok: true as const };
  }, "automation_retry");
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  if (!result.value.ok) return jsonError(result.value.reason, 409);
  return jsonOk({ retried: true, queued: true, status: "RUNNING" });
}
