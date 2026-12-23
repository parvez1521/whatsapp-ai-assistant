import type { BookingAppointment } from "@/generated/prisma/client";
import type { DatabaseTransaction } from "@/lib/database/client";
import { createDomainEventNotifications } from "@/lib/services/notification-service";
import { cancelAppointmentRemindersInTx, scheduleAppointmentRemindersInTx } from "@/lib/booking/appointment-reminders";
import {
  calculateCandidateSlots,
  formatUtcDateParts,
  localDateTimeToUtc,
  type BookingSettingInput,
  type CandidateSlot,
} from "@/lib/booking/slot-calculator";

export class BookingConflictError extends Error {
  readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = "BookingConflictError";
  }
}

export class BookingNotFoundError extends Error {
  readonly statusCode = 404;
  constructor(message: string) {
    super(message);
    this.name = "BookingNotFoundError";
  }
}

export class BookingValidationError extends Error {
  readonly statusCode = 400;
  constructor(message: string) {
    super(message);
    this.name = "BookingValidationError";
  }
}

export type BookingScopeContext = {
  organizationId: string;
  businessId: string;
};

export const DEFAULT_BOOKING_SETTINGS: BookingSettingInput & { autoConfirmEnabled: boolean } = {
  slotDurationMinutes: 30,
  bufferMinutes: 0,
  minNoticeMinutes: 60,
  maxAdvanceDays: 30,
  capacityPerSlot: 1,
  autoConfirmEnabled: false,
};

async function acquireBusinessBookingLock(tx: DatabaseTransaction, businessId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`booking:${businessId}`}))`;
}

async function loadBookingConfig(tx: DatabaseTransaction, businessId: string) {
  const [business, scheduleRules, scheduleExceptions, settingRow] = await Promise.all([
    tx.business.findUniqueOrThrow({
      where: { id: businessId },
      select: { id: true, timezone: true },
    }),
    tx.businessScheduleRule.findMany({
      where: { businessId },
      orderBy: { weekday: "asc" },
    }),
    tx.businessScheduleException.findMany({
      where: { businessId },
      orderBy: { date: "asc" },
    }),
    tx.bookingSetting.findUnique({
      where: { businessId },
    }),
  ]);

  const settings = settingRow
    ? {
        slotDurationMinutes: settingRow.slotDurationMinutes,
        bufferMinutes: settingRow.bufferMinutes,
        minNoticeMinutes: settingRow.minNoticeMinutes,
        maxAdvanceDays: settingRow.maxAdvanceDays,
        capacityPerSlot: settingRow.capacityPerSlot,
        autoConfirmEnabled: settingRow.autoConfirmEnabled,
      }
    : DEFAULT_BOOKING_SETTINGS;

  return {
    timezone: business.timezone || "UTC",
    scheduleRules: scheduleRules.map((r) => ({
      weekday: r.weekday,
      startTime: r.startTime,
      endTime: r.endTime,
      enabled: r.enabled,
    })),
    exceptions: scheduleExceptions.map((e) => ({
      date: e.date.toISOString().slice(0, 10),
      isClosed: e.isClosed,
      startTime: e.startTime,
      endTime: e.endTime,
    })),
    settings,
  };
}

export async function getBusinessAvailability(
  tx: DatabaseTransaction,
  context: BookingScopeContext,
  input: { fromDate: string; toDate: string; now?: Date },
): Promise<{
  timezone: string;
  settings: BookingSettingInput & { autoConfirmEnabled: boolean };
  slots: CandidateSlot[];
}> {
  const now = input.now ?? new Date();
  const config = await loadBookingConfig(tx, context.businessId);
  const bufferMs = config.settings.bufferMinutes * 60_000;
  const rangeStart = new Date(localDateTimeToUtc(input.fromDate, "00:00", config.timezone).getTime() - bufferMs - 86_400_000);
  const rangeEnd = new Date(localDateTimeToUtc(input.toDate, "23:59", config.timezone).getTime() + bufferMs + 86_400_000);

  const confirmedBookings = await tx.bookingAppointment.findMany({
    where: {
      businessId: context.businessId,
      status: "CONFIRMED",
      endAt: { gt: rangeStart },
      startAt: { lt: rangeEnd },
    },
    select: { startAt: true, endAt: true },
  });

  const slots = calculateCandidateSlots({
    timezone: config.timezone,
    fromDate: input.fromDate,
    toDate: input.toDate,
    now,
    scheduleRules: config.scheduleRules,
    exceptions: config.exceptions,
    settings: config.settings,
    confirmedBookings,
  });

  return { timezone: config.timezone, settings: config.settings, slots };
}

async function assertSlotAvailable(
  tx: DatabaseTransaction,
  context: BookingScopeContext,
  params: { startAt: Date; endAt: Date; excludeAppointmentId?: string; now: Date },
) {
  if (!(params.startAt instanceof Date) || !(params.endAt instanceof Date) || Number.isNaN(params.startAt.getTime()) || Number.isNaN(params.endAt.getTime())) {
    throw new BookingValidationError("Valid startAt and endAt timestamps are required.");
  }
  if (params.endAt <= params.startAt) {
    throw new BookingValidationError("Appointment endAt must be after startAt.");
  }

  const config = await loadBookingConfig(tx, context.businessId);
  const bufferMs = config.settings.bufferMinutes * 60_000;
  const windowStart = new Date(params.startAt.getTime() - bufferMs);
  const windowEnd = new Date(params.endAt.getTime() + bufferMs);

  const overlapping = await tx.bookingAppointment.findMany({
    where: {
      businessId: context.businessId,
      status: "CONFIRMED",
      ...(params.excludeAppointmentId ? { id: { not: params.excludeAppointmentId } } : {}),
      endAt: { gt: windowStart },
      startAt: { lt: windowEnd },
    },
    select: { startAt: true, endAt: true },
  });

  const localDate = formatUtcDateParts(params.startAt, config.timezone).date;
  const slots = calculateCandidateSlots({
    timezone: config.timezone,
    fromDate: localDate,
    toDate: localDate,
    now: params.now,
    scheduleRules: config.scheduleRules,
    exceptions: config.exceptions,
    settings: config.settings,
    confirmedBookings: overlapping,
  });

  const matchingSlot = slots.find(
    (s) =>
      s.startAt.getTime() === params.startAt.getTime() &&
      s.endAt.getTime() === params.endAt.getTime() &&
      s.remainingCapacity > 0,
  );

  if (!matchingSlot) {
    throw new BookingConflictError("Selected slot is unavailable or at full capacity.");
  }
}

export async function confirmAppointmentInTx(
  tx: DatabaseTransaction,
  context: BookingScopeContext,
  input: {
    bookingRequestId?: string | null;
    conversationId?: string | null;
    customerName?: string | null;
    customerPhone: string;
    serviceRequested?: string | null;
    startAt: Date;
    endAt: Date;
    notes?: string | null;
  },
  now = new Date(),
): Promise<BookingAppointment> {
  await acquireBusinessBookingLock(tx, context.businessId);

  if (input.bookingRequestId) {
    const request = await tx.bookingRequest.findFirst({
      where: { id: input.bookingRequestId, businessId: context.businessId },
      include: { appointment: { select: { id: true, status: true } } },
    });
    if (!request) {
      throw new BookingNotFoundError("Booking request not found.");
    }
    if (request.appointment && request.appointment.status === "CONFIRMED") {
      throw new BookingConflictError("Booking request already has a confirmed appointment.");
    }
    if (request.appointment && request.appointment.status === "CANCELLED") {
      await tx.bookingAppointment.update({
        where: { id: request.appointment.id },
        data: { bookingRequestId: null },
      });
    }
  }

  await assertSlotAvailable(tx, context, {
    startAt: input.startAt,
    endAt: input.endAt,
    now,
  });

  const appointment = await tx.bookingAppointment.create({
    data: {
      organizationId: context.organizationId,
      businessId: context.businessId,
      bookingRequestId: input.bookingRequestId ?? null,
      conversationId: input.conversationId ?? null,
      customerName: input.customerName ?? null,
      customerPhone: input.customerPhone,
      serviceRequested: input.serviceRequested ?? null,
      startAt: input.startAt,
      endAt: input.endAt,
      status: "CONFIRMED",
      notes: input.notes ?? null,
    },
  });

  if (input.bookingRequestId) {
    await tx.bookingRequest.update({
      where: { id: input.bookingRequestId },
      data: {
        status: "CONFIRMED",
        requestedSlotStartAt: input.startAt,
        requestedSlotEndAt: input.endAt,
      },
    });
  }

  await createDomainEventNotifications(tx, {
    organizationId: context.organizationId,
    businessId: context.businessId,
    conversationId: input.conversationId ?? null,
    eventKey: `appointment-confirmed:${appointment.id}`,
    type: "NEW_BOOKING_REQUEST",
    title: "Appointment confirmed",
    body: `${input.customerName || input.customerPhone} confirmed for ${input.startAt.toISOString()}.`,
    href: "/bookings",
  });

  await scheduleAppointmentRemindersInTx(tx, context, appointment, now);

  return appointment;
}

export async function rescheduleAppointmentInTx(
  tx: DatabaseTransaction,
  context: BookingScopeContext,
  input: {
    appointmentId: string;
    startAt: Date;
    endAt: Date;
    notes?: string | null;
  },
  now = new Date(),
): Promise<BookingAppointment> {
  await acquireBusinessBookingLock(tx, context.businessId);

  const existing = await tx.bookingAppointment.findFirst({
    where: { id: input.appointmentId, businessId: context.businessId },
  });
  if (!existing) {
    throw new BookingNotFoundError("Confirmed appointment not found.");
  }
  if (existing.status !== "CONFIRMED") {
    throw new BookingConflictError("Only confirmed appointments can be rescheduled.");
  }

  await assertSlotAvailable(tx, context, {
    startAt: input.startAt,
    endAt: input.endAt,
    excludeAppointmentId: existing.id,
    now,
  });

  const updated = await tx.bookingAppointment.update({
    where: { id: existing.id },
    data: {
      startAt: input.startAt,
      endAt: input.endAt,
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
  });

  if (existing.bookingRequestId) {
    await tx.bookingRequest.update({
      where: { id: existing.bookingRequestId },
      data: {
        requestedSlotStartAt: input.startAt,
        requestedSlotEndAt: input.endAt,
      },
    });
  }

  await cancelAppointmentRemindersInTx(tx, context, updated.id);
  await scheduleAppointmentRemindersInTx(tx, context, updated, now);

  return updated;
}

export async function cancelAppointmentInTx(
  tx: DatabaseTransaction,
  context: BookingScopeContext,
  input: { appointmentId: string; notes?: string | null },
  now = new Date(),
): Promise<{ appointment: BookingAppointment; alreadyCancelled: boolean }> {
  await acquireBusinessBookingLock(tx, context.businessId);

  const existing = await tx.bookingAppointment.findFirst({
    where: { id: input.appointmentId, businessId: context.businessId },
  });
  if (!existing) {
    throw new BookingNotFoundError("Appointment not found.");
  }
  if (existing.status === "CANCELLED") {
    return { appointment: existing, alreadyCancelled: true };
  }

  const updated = await tx.bookingAppointment.update({
    where: { id: existing.id },
    data: {
      status: "CANCELLED",
      cancelledAt: now,
      ...(input.notes !== undefined ? { notes: input.notes } : {}),
    },
  });

  if (existing.bookingRequestId) {
    await tx.bookingRequest.update({
      where: { id: existing.bookingRequestId },
      data: { status: "CLOSED" },
    });
  }

  await createDomainEventNotifications(tx, {
    organizationId: context.organizationId,
    businessId: context.businessId,
    conversationId: existing.conversationId ?? null,
    eventKey: `appointment-cancelled:${updated.id}`,
    type: "NEW_BOOKING_REQUEST",
    title: "Appointment cancelled",
    body: `${existing.customerName || existing.customerPhone} appointment was cancelled and the slot was freed.`,
    href: "/bookings",
  });

  await cancelAppointmentRemindersInTx(tx, context, updated.id);

  return { appointment: updated, alreadyCancelled: false };
}
