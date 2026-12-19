import { DomainEventSourceKind, DomainEventType, Prisma } from "@/generated/prisma/client";
import { z } from "zod";

const shortId = z.string().trim().min(1).max(128);
const nullableId = shortId.nullable();
const payloadSchemas = {
  CONTACT_CREATED: z.object({ contactId: shortId, phone: z.string().trim().min(1).max(80), name: z.string().max(160).nullable(), conversationId: nullableId }).strict(),
  LEAD_CREATED: z.object({ leadId: shortId, conversationId: nullableId, contactId: nullableId, status: z.string().max(32) }).strict(),
  BOOKING_REQUEST_CREATED: z.object({ bookingRequestId: shortId, conversationId: nullableId, status: z.string().max(32), confirmationRequired: z.literal(true) }).strict(),
  HUMAN_ASSISTANCE_REQUESTED: z.object({ conversationId: shortId, status: z.literal("NEEDS_HUMAN"), reason: z.enum(["assistant", "workflow", "agent"]) }).strict(),
  CONVERSATION_ASSIGNED: z.object({ conversationId: shortId, assignmentId: shortId, assignedToUserId: nullableId, previousAssigneeUserId: nullableId }).strict(),
  CONTACT_TAG_ADDED: z.object({ contactId: shortId, tagId: shortId, assignmentId: shortId }).strict(),
  CONTACT_TAG_REMOVED: z.object({ contactId: shortId, tagId: shortId, assignmentId: shortId }).strict(),
  CONVERSATION_STATUS_CHANGED: z.object({ conversationId: shortId, previousStatus: z.enum(["OPEN", "NEEDS_HUMAN", "CLOSED"]), status: z.enum(["OPEN", "NEEDS_HUMAN", "CLOSED"]), revision: z.number().int().positive() }).strict(),
} satisfies Record<DomainEventType, z.ZodTypeAny>;

export type DomainEventPayloads = { [K in DomainEventType]: z.infer<(typeof payloadSchemas)[K]> };
export type DomainEventCause = {
  eventId: string;
  correlationId: string;
  workflowId: string;
  executionId: string;
  depth: number;
  workflowPath: string[];
  transitionCount: number;
};
export type DomainEventSourceKindValue = DomainEventSourceKind;

export function parseDomainEventPayload<T extends DomainEventType>(eventType: T, payload: unknown): DomainEventPayloads[T] {
  return payloadSchemas[eventType].parse(payload) as DomainEventPayloads[T];
}

export function safeDomainEventPayload<T extends DomainEventType>(eventType: T, payload: unknown): Prisma.InputJsonValue {
  return parseDomainEventPayload(eventType, payload) as Prisma.InputJsonValue;
}

export type DomainEventRecordInput<T extends DomainEventType = DomainEventType> = {
  eventType: T;
  sourceType: string;
  sourceId: string;
  conversationId?: string | null;
  payload: DomainEventPayloads[T];
  sourceKind: DomainEventSourceKind;
  stateChangeId: string;
  cause?: DomainEventCause;
};
