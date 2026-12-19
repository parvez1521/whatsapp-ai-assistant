import { createHash } from "node:crypto";
import type { DatabaseTransaction } from "@/lib/database/client";
import type { DomainEventType } from "@/generated/prisma/client";
import { safeDomainEventPayload, type DomainEventRecordInput } from "@/lib/automation/events/domain-event-schema";
import type { PickTenantEventContext } from "@/lib/automation/events/event-types";

export async function recordDomainEvent<T extends DomainEventType>(
  tx: DatabaseTransaction,
  context: PickTenantEventContext,
  input: DomainEventRecordInput<T>,
) {
  const idempotencyKey = [context.organizationId, input.eventType, input.sourceType, input.sourceId, input.stateChangeId].join(":");
  const eventId = createHash("sha256").update(idempotencyKey).digest("hex");
  const cause = input.cause;
  await tx.domainEvent.createMany({
    data: [{
      eventId,
      idempotencyKey,
      organizationId: context.organizationId,
      businessId: context.businessId,
      eventType: input.eventType,
      sourceType: input.sourceType,
      sourceId: input.sourceId,
      conversationId: input.conversationId ?? null,
      payload: safeDomainEventPayload(input.eventType, input.payload),
      sourceKind: cause ? "WORKFLOW" : input.sourceKind,
      correlationId: cause?.correlationId ?? eventId,
      causationId: cause?.eventId ?? null,
      originWorkflowId: cause?.workflowId ?? null,
      originExecutionId: cause?.executionId ?? null,
      workflowDepth: cause ? cause.depth + 1 : 0,
      workflowPath: cause ? [...cause.workflowPath, cause.workflowId] : [],
      transitionCount: cause ? cause.transitionCount + 1 : 0,
    }],
    skipDuplicates: true,
  });
  return { eventId, duplicatePossible: false as const };
}
