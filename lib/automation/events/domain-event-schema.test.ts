import { describe, expect, it } from "vitest";
import { parseDomainEventPayload } from "@/lib/automation/events/domain-event-schema";

const validPayloads = {
  CONTACT_CREATED: { contactId: "contact-1", phone: "+15555550100", name: "Taylor", conversationId: null },
  LEAD_CREATED: { leadId: "lead-1", conversationId: "conversation-1", contactId: "contact-1", status: "NEW" },
  BOOKING_REQUEST_CREATED: { bookingRequestId: "booking-1", conversationId: "conversation-1", status: "NEW", confirmationRequired: true },
  HUMAN_ASSISTANCE_REQUESTED: { conversationId: "conversation-1", status: "NEEDS_HUMAN", reason: "agent" },
  CONVERSATION_ASSIGNED: { conversationId: "conversation-1", assignmentId: "assignment-1", assignedToUserId: "user-1", previousAssigneeUserId: null },
  CONTACT_TAG_ADDED: { contactId: "contact-1", tagId: "tag-1", assignmentId: "assignment-1" },
  CONTACT_TAG_REMOVED: { contactId: "contact-1", tagId: "tag-1", assignmentId: "assignment-1" },
  CONVERSATION_STATUS_CHANGED: { conversationId: "conversation-1", previousStatus: "OPEN", status: "CLOSED", revision: 2 },
} as const;

describe("domain event payload schemas", () => {
  it.each(Object.entries(validPayloads))("accepts %s and rejects extra fields", (eventType, payload) => {
    expect(parseDomainEventPayload(eventType as keyof typeof validPayloads, payload)).toEqual(payload);
    expect(() => parseDomainEventPayload(eventType as keyof typeof validPayloads, { ...payload, unexpected: "data" })).toThrow();
  });

  it("rejects a booking creation that claims confirmation", () => {
    expect(() => parseDomainEventPayload("BOOKING_REQUEST_CREATED", { ...validPayloads.BOOKING_REQUEST_CREATED, confirmationRequired: false })).toThrow();
  });
});
