import type { DatabaseTransaction } from "@/lib/database/client";
import {
  DEFAULT_BOOKING_SETTINGS,
  type BookingScopeContext,
} from "@/lib/booking/appointment-service";

export const DEFAULT_WEEKLY_RULES = [
  { weekday: 0, startTime: "09:00", endTime: "17:00", enabled: false },
  { weekday: 1, startTime: "09:00", endTime: "17:00", enabled: true },
  { weekday: 2, startTime: "09:00", endTime: "17:00", enabled: true },
  { weekday: 3, startTime: "09:00", endTime: "17:00", enabled: true },
  { weekday: 4, startTime: "09:00", endTime: "17:00", enabled: true },
  { weekday: 5, startTime: "09:00", endTime: "17:00", enabled: true },
  { weekday: 6, startTime: "09:00", endTime: "17:00", enabled: false },
];

export async function getBookingConfiguration(
  tx: DatabaseTransaction,
  context: BookingScopeContext,
) {
  const [business, rules, exceptions, settingRow] = await Promise.all([
    tx.business.findUniqueOrThrow({
      where: { id: context.businessId },
      select: { timezone: true },
    }),
    tx.businessScheduleRule.findMany({
      where: { businessId: context.businessId },
      orderBy: { weekday: "asc" },
    }),
    tx.businessScheduleException.findMany({
      where: { businessId: context.businessId },
      orderBy: { date: "asc" },
    }),
    tx.bookingSetting.findUnique({
      where: { businessId: context.businessId },
    }),
  ]);

  const ruleMap = new Map(rules.map((r) => [r.weekday, r]));
  const scheduleRules = DEFAULT_WEEKLY_RULES.map((def) => {
    const existing = ruleMap.get(def.weekday);
    return existing
      ? {
          weekday: existing.weekday,
          startTime: existing.startTime,
          endTime: existing.endTime,
          enabled: existing.enabled,
        }
      : def;
  });

  return {
    timezone: business.timezone || "UTC",
    settings: settingRow
      ? {
          slotDurationMinutes: settingRow.slotDurationMinutes,
          bufferMinutes: settingRow.bufferMinutes,
          minNoticeMinutes: settingRow.minNoticeMinutes,
          maxAdvanceDays: settingRow.maxAdvanceDays,
          capacityPerSlot: settingRow.capacityPerSlot,
          autoConfirmEnabled: settingRow.autoConfirmEnabled,
        }
      : DEFAULT_BOOKING_SETTINGS,
    scheduleRules,
    exceptions: exceptions.map((e) => ({
      id: e.id,
      date: e.date.toISOString().slice(0, 10),
      isClosed: e.isClosed,
      startTime: e.startTime,
      endTime: e.endTime,
      reason: e.reason,
    })),
  };
}

export async function saveBookingConfiguration(
  tx: DatabaseTransaction,
  context: BookingScopeContext,
  input: {
    slotDurationMinutes: number;
    bufferMinutes: number;
    minNoticeMinutes: number;
    maxAdvanceDays: number;
    capacityPerSlot: number;
    autoConfirmEnabled: boolean;
    scheduleRules: Array<{
      weekday: number;
      startTime: string;
      endTime: string;
      enabled: boolean;
    }>;
  },
) {
  await tx.bookingSetting.upsert({
    where: { businessId: context.businessId },
    create: {
      organizationId: context.organizationId,
      businessId: context.businessId,
      slotDurationMinutes: input.slotDurationMinutes,
      bufferMinutes: input.bufferMinutes,
      minNoticeMinutes: input.minNoticeMinutes,
      maxAdvanceDays: input.maxAdvanceDays,
      capacityPerSlot: input.capacityPerSlot,
      autoConfirmEnabled: input.autoConfirmEnabled,
    },
    update: {
      slotDurationMinutes: input.slotDurationMinutes,
      bufferMinutes: input.bufferMinutes,
      minNoticeMinutes: input.minNoticeMinutes,
      maxAdvanceDays: input.maxAdvanceDays,
      capacityPerSlot: input.capacityPerSlot,
      autoConfirmEnabled: input.autoConfirmEnabled,
    },
  });

  for (const rule of input.scheduleRules) {
    await tx.businessScheduleRule.upsert({
      where: {
        businessId_weekday: {
          businessId: context.businessId,
          weekday: rule.weekday,
        },
      },
      create: {
        organizationId: context.organizationId,
        businessId: context.businessId,
        weekday: rule.weekday,
        startTime: rule.startTime,
        endTime: rule.endTime,
        enabled: rule.enabled,
      },
      update: {
        startTime: rule.startTime,
        endTime: rule.endTime,
        enabled: rule.enabled,
      },
    });
  }

  return getBookingConfiguration(tx, context);
}

export async function upsertScheduleException(
  tx: DatabaseTransaction,
  context: BookingScopeContext,
  input: {
    date: string;
    isClosed: boolean;
    startTime?: string | null;
    endTime?: string | null;
    reason?: string | null;
  },
) {
  const dateObj = new Date(`${input.date}T00:00:00.000Z`);
  const row = await tx.businessScheduleException.upsert({
    where: {
      businessId_date: {
        businessId: context.businessId,
        date: dateObj,
      },
    },
    create: {
      organizationId: context.organizationId,
      businessId: context.businessId,
      date: dateObj,
      isClosed: input.isClosed,
      startTime: input.isClosed ? null : (input.startTime ?? null),
      endTime: input.isClosed ? null : (input.endTime ?? null),
      reason: input.reason ?? null,
    },
    update: {
      isClosed: input.isClosed,
      startTime: input.isClosed ? null : (input.startTime ?? null),
      endTime: input.isClosed ? null : (input.endTime ?? null),
      reason: input.reason ?? null,
    },
  });

  return {
    id: row.id,
    date: row.date.toISOString().slice(0, 10),
    isClosed: row.isClosed,
    startTime: row.startTime,
    endTime: row.endTime,
    reason: row.reason,
  };
}

export async function deleteScheduleException(
  tx: DatabaseTransaction,
  context: BookingScopeContext,
  exceptionId: string,
) {
  const result = await tx.businessScheduleException.deleteMany({
    where: { id: exceptionId, businessId: context.businessId },
  });
  return result.count > 0;
}

export async function listBookingAppointments(
  tx: DatabaseTransaction,
  context: BookingScopeContext,
  take = 50,
) {
  return tx.bookingAppointment.findMany({
    where: { businessId: context.businessId },
    orderBy: [{ status: "asc" }, { startAt: "asc" }],
    take,
    select: {
      id: true,
      bookingRequestId: true,
      conversationId: true,
      customerName: true,
      customerPhone: true,
      serviceRequested: true,
      startAt: true,
      endAt: true,
      status: true,
      notes: true,
      cancelledAt: true,
      createdAt: true,
    },
  });
}
