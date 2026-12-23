import { Prisma } from "@/generated/prisma/client";
import type { DatabaseTransaction } from "@/lib/database/client";
import { enqueueOutboundMessage } from "@/lib/queue/outbound-outbox";
import { getWhatsAppOptInStatus, recordWhatsAppOptIn } from "@/lib/whatsapp/template-eligibility";

/** Approved Meta template used for appointment reminders. */
export const APPOINTMENT_REMINDER_TEMPLATE = "appointment_reminder_v1";
/** Hours before the appointment at which a reminder is sent. */
export const REMINDER_OFFSETS_HOURS = [24, 2] as const;

export function reminderIdempotencyKey(appointmentId: string, offsetHours: number, startAt?: Date) {
  // startAt in the key lets a rescheduled appointment queue fresh reminders
  // while the cancelled ones stay cancelled.
  return `appointment-reminder:${appointmentId}:${offsetHours}h${startAt ? `:${startAt.getTime()}` : ""}`;
}

/** Reminder send times that are still in the future for an appointment. */
export function planReminderTimes(startAt: Date, now = new Date()): Array<{ offsetHours: number; sendAt: Date }> {
  const planned = REMINDER_OFFSETS_HOURS
    .map((offsetHours) => ({ offsetHours, sendAt: new Date(startAt.getTime() - offsetHours * 3_600_000) }))
    .filter((item) => item.sendAt.getTime() > now.getTime());
  if (planned.length) return planned;
  // Booked inside the last offset window: one immediate reminder if the
  // appointment is still comfortably ahead.
  if (startAt.getTime() - now.getTime() > 15 * 60_000) {
    return [{ offsetHours: 0, sendAt: now }];
  }
  return [];
}

/** Fill template body params: name, service, date, time, business — trimmed to the template's placeholder count. */
export function buildReminderBodyParams(
  components: unknown,
  input: { customerName?: string | null; serviceRequested?: string | null; startAt: Date; timezone: string; businessName: string },
): string[] {
  const values = [
    input.customerName?.trim() || "Customer",
    input.serviceRequested?.trim() || "appointment",
    new Intl.DateTimeFormat("en-IN", { timeZone: input.timezone, day: "numeric", month: "short", year: "numeric" }).format(input.startAt),
    new Intl.DateTimeFormat("en-IN", { timeZone: input.timezone, hour: "numeric", minute: "2-digit", hour12: true }).format(input.startAt),
    input.businessName,
  ];
  let needed = values.length;
  if (Array.isArray(components)) {
    const body = components.find((c) => c && typeof c === "object" && String((c as { type?: string }).type).toUpperCase() === "BODY") as { text?: string } | undefined;
    const indices = [...(body?.text ?? "").matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
    if (indices.length) needed = Math.max(...indices);
  }
  return Array.from({ length: needed }, (_, i) => values[i] ?? values[values.length - 1]);
}

type ReminderAppointment = {
  id: string;
  conversationId: string | null;
  customerName: string | null;
  customerPhone: string;
  serviceRequested: string | null;
  startAt: Date;
};

/**
 * Schedule appointment reminder template messages through the durable outbox.
 * The worker only claims a job once availableAt passes, template eligibility
 * (APPROVED + opt-in) is re-checked at send time, and the idempotency key
 * makes re-scheduling the same reminder a no-op. Returns how many were queued.
 */
export async function scheduleAppointmentRemindersInTx(
  tx: DatabaseTransaction,
  context: { organizationId: string; businessId: string },
  appointment: ReminderAppointment,
  now = new Date(),
): Promise<number> {
  if (!appointment.conversationId) return 0;
  const planned = planReminderTimes(appointment.startAt, now);
  if (!planned.length) return 0;

  const conversation = await tx.conversation.findFirst({
    where: { id: appointment.conversationId, businessId: context.businessId },
    select: { id: true, whatsappChannelId: true },
  });
  if (!conversation?.whatsappChannelId) return 0;

  const [business, template] = await Promise.all([
    tx.business.findUnique({ where: { id: context.businessId }, select: { name: true, timezone: true } }),
    tx.whatsAppTemplate.findFirst({
      where: { businessId: context.businessId, channelId: conversation.whatsappChannelId, name: APPOINTMENT_REMINDER_TEMPLATE, status: "APPROVED" },
      select: { id: true, name: true, language: true, components: true },
    }),
  ]);
  if (!business || !template) return 0;

  // A confirmed booking is consent for a utility reminder, unless the
  // customer has explicitly opted out.
  const optIn = await getWhatsAppOptInStatus(tx, context, appointment.customerPhone);
  if (optIn.optedOut) return 0;
  if (!optIn.optedIn) {
    await recordWhatsAppOptIn(tx, context, { phone: appointment.customerPhone, source: "appointment_booking", now });
  }

  const bodyParams = buildReminderBodyParams(template.components, {
    customerName: appointment.customerName,
    serviceRequested: appointment.serviceRequested,
    startAt: appointment.startAt,
    timezone: business.timezone || "Asia/Kolkata",
    businessName: business.name,
  });

  let queued = 0;
  for (const { offsetHours, sendAt } of planned) {
    const idempotencyKey = reminderIdempotencyKey(appointment.id, offsetHours, appointment.startAt);
    const existing = await tx.outboundMessageJob.findUnique({ where: { idempotencyKey }, select: { id: true } });
    if (existing) continue;
    const message = await tx.message.create({
      data: {
        businessId: context.businessId,
        conversationId: conversation.id,
        whatsappChannelId: conversation.whatsappChannelId,
        direction: "OUTBOUND",
        role: "SYSTEM",
        messageType: "template",
        content: `Appointment reminder (${template.name})`,
        deliveryStatus: "PENDING",
        metadata: { kind: "appointment_reminder", appointmentId: appointment.id, offsetHours, templateName: template.name } as Prisma.InputJsonValue,
      },
    });
    await enqueueOutboundMessage(tx, {
      organizationId: context.organizationId,
      businessId: context.businessId,
      channelId: conversation.whatsappChannelId,
      conversationId: conversation.id,
      messageId: message.id,
      idempotencyKey,
      payload: { kind: "template", templateId: template.id, templateName: template.name, language: template.language, params: { body: bodyParams } },
      availableAt: sendAt,
    });
    queued += 1;
  }
  return queued;
}

/** Cancel not-yet-sent reminders (appointment cancelled or rescheduled). */
export async function cancelAppointmentRemindersInTx(
  tx: DatabaseTransaction,
  context: { businessId: string },
  appointmentId: string,
): Promise<number> {
  const jobs = await tx.outboundMessageJob.findMany({
    where: {
      businessId: context.businessId,
      status: "QUEUED",
      idempotencyKey: { startsWith: `appointment-reminder:${appointmentId}:` },
    },
    select: { id: true, messageId: true },
  });
  if (!jobs.length) return 0;
  await tx.outboundMessageJob.updateMany({
    where: { id: { in: jobs.map((j) => j.id) }, businessId: context.businessId, status: "QUEUED" },
    data: { status: "CANCELLED", lastErrorCode: "appointment_reminder_cancelled" },
  });
  await tx.message.updateMany({
    where: { id: { in: jobs.map((j) => j.messageId) }, businessId: context.businessId, deliveryStatus: "PENDING" },
    data: { deliveryStatus: "CANCELLED" },
  });
  return jobs.length;
}
