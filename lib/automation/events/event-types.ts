export type PickTenantEventContext = { organizationId: string; businessId: string };

export const DOMAIN_EVENT_TYPES = [
  "CONTACT_CREATED",
  "LEAD_CREATED",
  "BOOKING_REQUEST_CREATED",
  "HUMAN_ASSISTANCE_REQUESTED",
  "CONVERSATION_ASSIGNED",
  "CONTACT_TAG_ADDED",
  "CONTACT_TAG_REMOVED",
  "CONVERSATION_STATUS_CHANGED",
] as const;
