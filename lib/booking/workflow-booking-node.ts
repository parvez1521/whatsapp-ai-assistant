import type { DomainEventCause } from "@/lib/automation/events/domain-event-schema";
import {
  BookingConflictError,
  BookingValidationError,
  confirmAppointmentInTx,
  getBusinessAvailability,
  type BookingScopeContext,
} from "@/lib/booking/appointment-service";
import { addDaysToLocalDate, formatUtcDateParts } from "@/lib/booking/slot-calculator";
import type { DatabaseTransaction } from "@/lib/database/client";
import { upsertBookingRequest } from "@/lib/services/crm-service";

export type WorkflowBookingNodeResult = {
  createdOrUpdated: boolean;
  recordType: "booking_request" | "booking_appointment";
  bookingId: string;
  appointmentId?: string;
  status: string;
  confirmationRequired: boolean;
  appointmentConfirmed: boolean;
  conflictReason?: string;
  offeredSlots?: Array<{ startAt: string; endAt: string; localDate: string; localStartTime: string; localEndTime: string }>;
};

export async function executeBookingCreateRequestNode(
  tx: DatabaseTransaction,
  context: BookingScopeContext,
  input: {
    conversationId: string;
    customerName?: string | null;
    customerPhone: string;
    config: {
      serviceRequested?: string;
      preferredDateText?: string;
      preferredTimeText?: string;
      notes?: string;
      offerCandidateSlots?: boolean;
      chosenSlotStartAt?: string;
      chosenSlotEndAt?: string;
    };
    cause?: DomainEventCause;
    now?: Date;
  },
): Promise<WorkflowBookingNodeResult> {
  const now = input.now ?? new Date();
  const chosenStart = input.config.chosenSlotStartAt ? new Date(input.config.chosenSlotStartAt) : null;
  const chosenEnd = input.config.chosenSlotEndAt ? new Date(input.config.chosenSlotEndAt) : null;

  let offeredSlots: Array<{ startAt: string; endAt: string; localDate: string; localStartTime: string; localEndTime: string }> = [];
  if (input.config.offerCandidateSlots) {
    const business = await tx.business.findUniqueOrThrow({
      where: { id: context.businessId },
      select: { timezone: true },
    });
    const fromDate = formatUtcDateParts(now, business.timezone || "UTC").date;
    const toDate = addDaysToLocalDate(fromDate, 6);
    const availability = await getBusinessAvailability(tx, context, { fromDate, toDate, now });
    offeredSlots = availability.slots.slice(0, 6).map((s) => ({
      startAt: s.startAt.toISOString(),
      endAt: s.endAt.toISOString(),
      localDate: s.localDate,
      localStartTime: s.localStartTime,
      localEndTime: s.localEndTime,
    }));
  }

  const booking = await upsertBookingRequest(tx, context, {
    conversationId: input.conversationId,
    customerPhone: input.customerPhone,
    bookingData: {
      name: input.customerName ?? null,
      phone: input.customerPhone,
      serviceRequested: input.config.serviceRequested,
      preferredDateText: input.config.preferredDateText,
      preferredTimeText: input.config.preferredTimeText,
      notes: input.config.notes,
      requestedSlotStartAt: chosenStart,
      requestedSlotEndAt: chosenEnd,
    },
    cause: input.cause,
  });

  if (chosenStart && chosenEnd) {
    const setting = await tx.bookingSetting.findUnique({
      where: { businessId: context.businessId },
      select: { autoConfirmEnabled: true },
    });

    if (setting?.autoConfirmEnabled) {
      try {
        const appointment = await confirmAppointmentInTx(
          tx,
          context,
          {
            bookingRequestId: booking.id,
            conversationId: input.conversationId,
            customerName: input.customerName ?? null,
            customerPhone: input.customerPhone,
            serviceRequested: input.config.serviceRequested ?? null,
            startAt: chosenStart,
            endAt: chosenEnd,
            notes: input.config.notes ?? null,
          },
          now,
        );
        return {
          createdOrUpdated: true,
          recordType: "booking_appointment",
          bookingId: booking.id,
          appointmentId: appointment.id,
          status: appointment.status,
          confirmationRequired: false,
          appointmentConfirmed: true,
          ...(offeredSlots.length ? { offeredSlots } : {}),
        };
      } catch (error) {
        if (error instanceof BookingConflictError || error instanceof BookingValidationError) {
          return {
            createdOrUpdated: true,
            recordType: "booking_request",
            bookingId: booking.id,
            status: booking.status,
            confirmationRequired: true,
            appointmentConfirmed: false,
            conflictReason: error.message,
            ...(offeredSlots.length ? { offeredSlots } : {}),
          };
        }
        throw error;
      }
    }
  }

  return {
    createdOrUpdated: true,
    recordType: "booking_request",
    bookingId: booking.id,
    status: booking.status,
    confirmationRequired: true,
    appointmentConfirmed: false,
    ...(offeredSlots.length ? { offeredSlots } : {}),
  };
}
