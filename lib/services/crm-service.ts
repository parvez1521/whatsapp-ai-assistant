import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantContext } from "@/lib/database/tenant-authorization";
import type { WorkerTenantContext } from "@/lib/database/tenant-authorization";
import { createTenantAuditLog } from "@/lib/services/audit-service";
import { createDomainEventNotifications } from "@/lib/services/notification-service";
import { DomainEventSourceKind } from "@/generated/prisma/client";
import { recordDomainEvent } from "@/lib/automation/events/domain-event-writer";
import type { DomainEventCause } from "@/lib/automation/events/domain-event-schema";

export async function upsertLeadForConversation(tx: DatabaseTransaction, context: Pick<WorkerTenantContext, "businessId" | "organizationId">, input: {
  conversationId: string; customerPhone: string; leadData: { name?: string | null; phone?: string | null; serviceNeeded?: string | null };
  sourceKind?: DomainEventSourceKind; cause?: DomainEventCause;
}) {
  const existing = await tx.lead.findFirst({
    where: { businessId: context.businessId, OR: [{ conversationId: input.conversationId }, { phone: input.customerPhone, status: { not: "CLOSED" } }] },
    orderBy: { createdAt: "desc" },
  });
  if (existing) return tx.lead.update({
    where: { id: existing.id, businessId: context.businessId },
    data: { name: input.leadData.name ?? existing.name, phone: input.leadData.phone ?? existing.phone, serviceNeeded: input.leadData.serviceNeeded ?? existing.serviceNeeded },
  });
  const lead = await tx.lead.create({ data: {
    businessId: context.businessId, conversationId: input.conversationId,
    name: input.leadData.name ?? null, phone: input.leadData.phone ?? input.customerPhone,
    serviceNeeded: input.leadData.serviceNeeded ?? null,
  } });
  const conversation = await tx.conversation.findFirst({ where: { id: input.conversationId, businessId: context.businessId }, select: { contactId: true } });
  await recordDomainEvent(tx, context, {
    eventType: "LEAD_CREATED", sourceType: "Lead", sourceId: lead.id, stateChangeId: lead.id, conversationId: input.conversationId,
    sourceKind: input.cause ? DomainEventSourceKind.WORKFLOW : input.sourceKind ?? DomainEventSourceKind.EXTERNAL,
    payload: { leadId: lead.id, conversationId: input.conversationId, contactId: conversation?.contactId ?? null, status: lead.status }, cause: input.cause,
  });
  await createDomainEventNotifications(tx, { organizationId: context.organizationId, businessId: context.businessId,
    conversationId: input.conversationId, eventKey: `lead-created:${lead.id}`, type: "NEW_LEAD", title: "New lead received",
    body: "A new lead was captured from a customer conversation.", href: `/conversations/${input.conversationId}` });
  return lead;
}

export async function upsertBookingRequest(tx: DatabaseTransaction, context: Pick<WorkerTenantContext, "businessId" | "organizationId">, input: {
  conversationId: string; customerPhone: string;
  bookingData: {
    name?: string | null; phone?: string | null; serviceRequested?: string | null;
    preferredDateText?: string | null; preferredTimeText?: string | null; notes?: string | null;
    requestedSlotStartAt?: Date | null; requestedSlotEndAt?: Date | null;
  };
  sourceKind?: DomainEventSourceKind; cause?: DomainEventCause;
}) {
  const existing = await tx.bookingRequest.findFirst({
    where: { businessId: context.businessId, OR: [{ conversationId: input.conversationId }, { phone: input.customerPhone, status: { not: "CLOSED" } }] },
    orderBy: { createdAt: "desc" },
  });
  if (existing) return tx.bookingRequest.update({
    where: { id: existing.id, businessId: context.businessId },
    data: { name: input.bookingData.name ?? existing.name, phone: input.bookingData.phone ?? existing.phone,
      serviceRequested: input.bookingData.serviceRequested ?? existing.serviceRequested,
      preferredDateText: input.bookingData.preferredDateText ?? existing.preferredDateText,
      preferredTimeText: input.bookingData.preferredTimeText ?? existing.preferredTimeText,
      requestedSlotStartAt: input.bookingData.requestedSlotStartAt ?? existing.requestedSlotStartAt,
      requestedSlotEndAt: input.bookingData.requestedSlotEndAt ?? existing.requestedSlotEndAt,
      notes: input.bookingData.notes ?? existing.notes },
  });
  const booking = await tx.bookingRequest.create({ data: {
    businessId: context.businessId, conversationId: input.conversationId,
    name: input.bookingData.name ?? null, phone: input.bookingData.phone ?? input.customerPhone,
    serviceRequested: input.bookingData.serviceRequested ?? null,
    preferredDateText: input.bookingData.preferredDateText ?? null,
    preferredTimeText: input.bookingData.preferredTimeText ?? null,
    requestedSlotStartAt: input.bookingData.requestedSlotStartAt ?? null,
    requestedSlotEndAt: input.bookingData.requestedSlotEndAt ?? null,
    notes: input.bookingData.notes ?? null,
  } });
  await recordDomainEvent(tx, context, {
    eventType: "BOOKING_REQUEST_CREATED", sourceType: "BookingRequest", sourceId: booking.id, stateChangeId: booking.id, conversationId: input.conversationId,
    sourceKind: input.cause ? DomainEventSourceKind.WORKFLOW : input.sourceKind ?? DomainEventSourceKind.EXTERNAL,
    payload: { bookingRequestId: booking.id, conversationId: input.conversationId, status: booking.status, confirmationRequired: true }, cause: input.cause,
  });
  await createDomainEventNotifications(tx, { organizationId: context.organizationId, businessId: context.businessId,
    conversationId: input.conversationId, eventKey: `booking-created:${booking.id}`, type: "NEW_BOOKING_REQUEST", title: "New booking request",
    body: "A customer requested an appointment that needs staff review.", href: `/conversations/${input.conversationId}` });
  await createDomainEventNotifications(tx, { organizationId: context.organizationId, businessId: context.businessId,
    conversationId: input.conversationId, eventKey: `booking-pending:${booking.id}`, type: "APPOINTMENT_PENDING_CONFIRMATION", title: "Appointment awaiting confirmation",
    body: "Review and confirm the requested appointment with the customer.", href: `/conversations/${input.conversationId}` });
  return booking;
}

export async function updateLeadForConversation(tx: DatabaseTransaction, context: Pick<WorkerTenantContext, "businessId">, conversationId: string, input: {
  serviceNeeded?: string; status?: "NEW" | "CONTACTED" | "CLOSED";
}) {
  const existing = await tx.lead.findFirst({ where: { businessId: context.businessId, conversationId }, orderBy: { createdAt: "desc" }, select: { id: true } });
  if (!existing) return null;
  return tx.lead.update({ where: { id: existing.id, businessId: context.businessId }, data: {
    ...(input.serviceNeeded !== undefined ? { serviceNeeded: input.serviceNeeded } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
  } });
}

export async function updateBookingRequestForConversation(tx: DatabaseTransaction, context: Pick<WorkerTenantContext, "businessId">, conversationId: string, input: {
  serviceRequested?: string; preferredDateText?: string; preferredTimeText?: string; notes?: string; status?: "NEW" | "CONTACTED" | "CLOSED";
}) {
  const existing = await tx.bookingRequest.findFirst({ where: { businessId: context.businessId, conversationId }, orderBy: { createdAt: "desc" }, select: { id: true } });
  if (!existing) return null;
  return tx.bookingRequest.update({ where: { id: existing.id, businessId: context.businessId }, data: {
    ...(input.serviceRequested !== undefined ? { serviceRequested: input.serviceRequested } : {}),
    ...(input.preferredDateText !== undefined ? { preferredDateText: input.preferredDateText } : {}),
    ...(input.preferredTimeText !== undefined ? { preferredTimeText: input.preferredTimeText } : {}),
    ...(input.notes !== undefined ? { notes: input.notes } : {}),
    ...(input.status !== undefined ? { status: input.status } : {}),
  } });
}

export async function updateLeadStatus({
  tx,
  context,
  leadId,
  notes,
  status,
}: {
  tx: DatabaseTransaction;
  context: TenantContext;
  leadId: string;
  status: "NEW" | "CONTACTED" | "CLOSED";
  notes?: string;
}) {
  const existingLead = await tx.lead.findFirst({
    where: {
      id: leadId,
      businessId: context.businessId,
    },
    select: { id: true },
  });

  if (!existingLead) {
    throw new Error("Lead not found.");
  }

  const lead = await tx.lead.update({
    where: {
      id: leadId,
    },
    data: {
      status,
      notes: notes || null,
    },
  });

  await createTenantAuditLog(tx, {
    action: "lead.updated",
    businessId: context.businessId,
    entityId: lead.id,
    entityType: "lead",
    payload: {
      status,
      notes,
    },
    userId: context.userId,
  });

  return lead;
}

export async function updateBookingStatus({
  tx,
  context,
  bookingId,
  notes,
  status,
}: {
  tx: DatabaseTransaction;
  context: TenantContext;
  bookingId: string;
  status: "NEW" | "CONTACTED" | "CONFIRMED" | "CLOSED";
  notes?: string;
}) {
  const existingBooking = await tx.bookingRequest.findFirst({
    where: {
      id: bookingId,
      businessId: context.businessId,
    },
    select: { id: true },
  });

  if (!existingBooking) {
    throw new Error("Booking request not found.");
  }

  const booking = await tx.bookingRequest.update({
    where: {
      id: bookingId,
    },
    data: {
      status,
      notes: notes || null,
    },
  });

  await createTenantAuditLog(tx, {
    action: "booking.updated",
    businessId: context.businessId,
    entityId: booking.id,
    entityType: "bookingRequest",
    payload: {
      status,
      notes,
    },
    userId: context.userId,
  });

  return booking;
}
