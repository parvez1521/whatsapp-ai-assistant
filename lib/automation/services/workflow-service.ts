import { Prisma, AutomationWorkflowStatus } from "@/generated/prisma/client";
import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantContext } from "@/lib/database/tenant-authorization";
import { validateWorkflowDefinition, workflowDefinitionSchema } from "@/lib/automation/schemas/workflow.schema";
import { validateSendTemplateNodeForPublish, WorkflowTemplateNodeError } from "@/lib/whatsapp/workflow-template-node";

export class WorkflowServiceError extends Error {
  constructor(message: string, readonly code: "NOT_FOUND" | "INVALID" | "FORBIDDEN") { super(message); }
}

const workflowScope = (context: TenantContext) => ({ businessId: context.businessId, organizationId: context.organizationId });

export async function listWorkflows(tx: DatabaseTransaction, context: TenantContext) {
  return tx.automationWorkflow.findMany({
    where: workflowScope(context),
    include: { _count: { select: { versions: true, executions: true } } },
    orderBy: [{ priority: "asc" }, { updatedAt: "desc" }],
  });
}

export async function getWorkflow(tx: DatabaseTransaction, context: TenantContext, workflowId: string) {
  return tx.automationWorkflow.findFirst({
    where: { id: workflowId, ...workflowScope(context) },
    include: { versions: { orderBy: { version: "desc" } }, _count: { select: { executions: true } } },
  });
}

export async function createWorkflow(tx: DatabaseTransaction, context: TenantContext, input: {
  name: string; description?: string; priority?: number; definition: unknown;
}) {
  const draft = workflowDefinitionSchema.safeParse(input.definition);
  if (!draft.success) throw new WorkflowServiceError("Workflow definition contains unsupported node data.", "INVALID");
  return tx.automationWorkflow.create({ data: {
    ...workflowScope(context), name: input.name.trim(), description: input.description?.trim() || null,
    priority: input.priority ?? 100, draftDefinition: draft.data as Prisma.InputJsonValue,
  } });
}

export async function updateWorkflow(tx: DatabaseTransaction, context: TenantContext, workflowId: string, input: {
  name?: string; description?: string | null; priority?: number; definition?: unknown;
}) {
  const found = await tx.automationWorkflow.findFirst({ where: { id: workflowId, ...workflowScope(context) }, select: { id: true } });
  if (!found) throw new WorkflowServiceError("Workflow not found.", "NOT_FOUND");
  const data: Prisma.AutomationWorkflowUpdateManyMutationInput = {
    ...(input.name !== undefined ? { name: input.name.trim() } : {}),
    ...(input.description !== undefined ? { description: input.description?.trim() || null } : {}),
    ...(input.priority !== undefined ? { priority: input.priority } : {}),
  };
  if (input.definition !== undefined) {
    const parsed = workflowDefinitionSchema.safeParse(input.definition);
    if (!parsed.success) throw new WorkflowServiceError("Workflow definition contains unsupported node data.", "INVALID");
    data.draftDefinition = parsed.data as Prisma.InputJsonValue;
  }
  await tx.automationWorkflow.updateMany({ where: { id: workflowId, ...workflowScope(context) }, data });
  return getWorkflow(tx, context, workflowId);
}

export async function publishWorkflow(tx: DatabaseTransaction, context: TenantContext, workflowId: string) {
  const workflow = await getWorkflow(tx, context, workflowId);
  if (!workflow) throw new WorkflowServiceError("Workflow not found.", "NOT_FOUND");
  const validation = validateWorkflowDefinition(workflow.draftDefinition);
  if (!validation.definition || validation.issues.length) {
    throw new WorkflowServiceError(validation.issues.map((issue) => issue.message).join(" ") || "Workflow is invalid.", "INVALID");
  }
  for (const node of validation.definition.nodes) {
    if (node.kind === "whatsapp.send_template") {
      try {
        await validateSendTemplateNodeForPublish(tx, context.businessId, node.config);
      } catch (error) {
        if (error instanceof WorkflowTemplateNodeError) {
          throw new WorkflowServiceError(error.message, "INVALID");
        }
        throw error;
      }
    }
  }
  const version = (workflow.versions[0]?.version ?? 0) + 1;
  const published = await tx.automationWorkflowVersion.create({ data: {
    workflowId, version, definition: validation.definition as Prisma.InputJsonValue,
  } });
  return { version: published, workflow };
}

export async function activateWorkflowVersion(tx: DatabaseTransaction, context: TenantContext, workflowId: string, version: number) {
  const target = await tx.automationWorkflowVersion.findFirst({ where: { workflowId, version } });
  if (!target) throw new WorkflowServiceError("Published version not found.", "NOT_FOUND");
  const validation = validateWorkflowDefinition(target.definition);
  if (!validation.definition || validation.issues.length) throw new WorkflowServiceError("Published version failed validation.", "INVALID");
  const changed = await tx.automationWorkflow.updateMany({
    where: { id: workflowId, ...workflowScope(context) },
    data: { activeVersion: version, status: AutomationWorkflowStatus.ACTIVE },
  });
  if (!changed.count) throw new WorkflowServiceError("Workflow not found.", "NOT_FOUND");
  return getWorkflow(tx, context, workflowId);
}

export async function setWorkflowStatus(tx: DatabaseTransaction, context: TenantContext, workflowId: string, status: "DRAFT" | "DISABLED") {
  const changed = await tx.automationWorkflow.updateMany({ where: { id: workflowId, ...workflowScope(context) }, data: { status } });
  if (!changed.count) throw new WorkflowServiceError("Workflow not found.", "NOT_FOUND");
  return getWorkflow(tx, context, workflowId);
}

export async function listExecutions(tx: DatabaseTransaction, context: TenantContext, limit = 50) {
  const executions = await tx.automationExecution.findMany({
    where: workflowScope(context),
    include: { workflow: { select: { id: true, name: true, status: true, activeVersion: true } }, workflowVersion: { select: { version: true } }, domainEvent: { select: { eventId: true, eventType: true, sourceKind: true, sourceType: true, sourceId: true, correlationId: true, causationId: true, originWorkflowId: true, originExecutionId: true, workflowDepth: true, workflowPath: true, transitionCount: true, createdAt: true } }, steps: { orderBy: [{ startedAt: "asc" }, { id: "asc" }] }, recoveryEvents: { orderBy: { createdAt: "asc" }, include: { actor: { select: { name: true } } } } },
    orderBy: { startedAt: "desc" }, take: Math.max(1, Math.min(100, limit)),
  });
  const failed = executions.filter((execution) => execution.status === "FAILED" || execution.status === "DEAD_LETTER");
  if (!failed.length) return executions.map((execution) => ({ ...execution, retryEligible: false, retryReason: null, retryHistory: [] as Array<{ createdAt: Date; actorName: string | null; priorAttempt: number | null }> }));
  const conversationIds = failed.flatMap((execution) => execution.conversationId ? [execution.conversationId] : []);
  const retryKeys = failed.map((execution) => ({ idempotencyKey: { startsWith: `automation:${execution.id}:` } }));
  const [conversations, inboundMessages, ambiguousJobs, retryAudit] = await Promise.all([
    tx.conversation.findMany({ where: { businessId: context.businessId, id: { in: conversationIds } }, select: { id: true, autoReplyPaused: true, whatsappChannelId: true } }),
    tx.message.findMany({ where: { businessId: context.businessId, direction: "INBOUND", OR: failed.filter((e) => e.conversationId).map((e) => ({ conversationId: e.conversationId!, channelMessageId: e.triggerEventId })) }, select: { conversationId: true, channelMessageId: true } }),
    tx.outboundMessageJob.findMany({ where: { businessId: context.businessId, status: "AMBIGUOUS", OR: retryKeys }, select: { idempotencyKey: true } }),
    tx.auditLog.findMany({ where: { businessId: context.businessId, action: "automation.execution.retry", entityType: "automation_execution", entityId: { in: failed.map((e) => e.id) } }, orderBy: { createdAt: "desc" }, select: { entityId: true, createdAt: true, payload: true, user: { select: { name: true } } } }),
  ]);
  const permanent = new Set(["conversation_not_available", "lead_not_found", "booking_request_not_found", "contact_tag_not_found", "invalid_automation_assignee", "empty_automation_reply", "workflow_cycle_detected", "workflow_node_missing", "workflow_step_limit_exceeded", "automation_step_attempts_exhausted"]);
  const reasons = new Map<string, string | null>();
  for (const execution of failed) {
    const conversation = conversations.find((item) => item.id === execution.conversationId);
    const hasInbound = inboundMessages.some((message) => message.conversationId === execution.conversationId && message.channelMessageId === execution.triggerEventId);
    const ambiguous = ambiguousJobs.some((job) => job.idempotencyKey.startsWith(`automation:${execution.id}:`));
    const failedSteps = execution.steps.filter((step) => step.status === "FAILED");
    const reason = execution.status === "DEAD_LETTER" ? "Execution is dead-lettered and cannot be retried."
      : execution.workflow.status !== "ACTIVE" || execution.workflow.activeVersion !== execution.workflowVersion.version ? "The pinned workflow version is no longer active."
      : execution.attempts >= 5 || failedSteps.some((step) => step.attempts >= 5) ? "Retry limit reached."
      : execution.retryAfter && execution.retryAfter > new Date() ? "Automatic retry backoff is still active."
      : permanent.has(execution.errorCode ?? "") || failedSteps.some((step) => permanent.has(step.errorCode ?? "")) ? "This failure is permanent."
      : !conversation || !conversation.whatsappChannelId || conversation.autoReplyPaused ? "Conversation unavailable or human takeover is active."
      : ambiguous ? "An outbound message is ambiguous and requires reconciliation."
      : !hasInbound ? "Original inbound event is unavailable."
      : null;
    reasons.set(execution.id, reason);
  }
  const retryHistory = new Map<string, Array<{ createdAt: Date; actorName: string | null; priorAttempt: number | null }>>();
  for (const log of retryAudit) {
    const payload = log.payload && typeof log.payload === "object" && !Array.isArray(log.payload) ? log.payload as Record<string, unknown> : {};
    const list = retryHistory.get(log.entityId) ?? [];
    list.push({ createdAt: log.createdAt, actorName: log.user?.name ?? null, priorAttempt: typeof payload.priorAttempt === "number" ? payload.priorAttempt : null });
    retryHistory.set(log.entityId, list);
  }
  return executions.map((execution) => ({ ...execution, retryEligible: execution.status === "FAILED" && reasons.get(execution.id) === null, retryReason: reasons.get(execution.id) ?? null, retryHistory: retryHistory.get(execution.id) ?? [] }));
}
