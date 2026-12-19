import { z } from "zod";

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export const scheduleRuleSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    startTime: z.string().regex(TIME_RE, "Use HH:MM 24-hour format."),
    endTime: z.string().regex(TIME_RE, "Use HH:MM 24-hour format."),
    enabled: z.boolean(),
  })
  .refine((r) => r.startTime < r.endTime, {
    message: "End time must be after start time.",
    path: ["endTime"],
  });

export const bookingSettingsUpdateSchema = z.object({
  slotDurationMinutes: z.number().int().min(5).max(480),
  bufferMinutes: z.number().int().min(0).max(240),
  minNoticeMinutes: z.number().int().min(0).max(43200),
  maxAdvanceDays: z.number().int().min(1).max(365),
  capacityPerSlot: z.number().int().min(1).max(100),
  autoConfirmEnabled: z.boolean(),
  scheduleRules: z.array(scheduleRuleSchema).length(7),
});

export const scheduleExceptionCreateSchema = z
  .object({
    date: z.string().regex(DATE_RE, "Use YYYY-MM-DD date format."),
    isClosed: z.boolean(),
    startTime: z.string().regex(TIME_RE, "Use HH:MM 24-hour format.").nullable().optional(),
    endTime: z.string().regex(TIME_RE, "Use HH:MM 24-hour format.").nullable().optional(),
    reason: z.string().trim().max(500).nullable().optional(),
  })
  .refine(
    (e) =>
      e.isClosed ||
      (typeof e.startTime === "string" &&
        typeof e.endTime === "string" &&
        e.startTime < e.endTime),
    {
      message: "Custom hours require startTime < endTime when not closed.",
      path: ["endTime"],
    },
  );

export const confirmAppointmentSchema = z.object({
  bookingRequestId: z.string().min(1).nullable().optional(),
  conversationId: z.string().min(1).nullable().optional(),
  customerName: z.string().trim().max(120).nullable().optional(),
  customerPhone: z.string().trim().min(3).max(40),
  serviceRequested: z.string().trim().max(200).nullable().optional(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export const updateAppointmentSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reschedule"),
    startAt: z.string().datetime(),
    endAt: z.string().datetime(),
    notes: z.string().trim().max(1000).nullable().optional(),
  }),
  z.object({
    action: z.literal("cancel"),
    notes: z.string().trim().max(1000).nullable().optional(),
  }),
]);
