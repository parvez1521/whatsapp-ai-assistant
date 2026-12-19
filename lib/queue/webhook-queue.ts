import { Prisma } from "@/generated/prisma/client";
import { createHash } from "node:crypto";
import { randomUUID } from "node:crypto";
import { encryptQueuePayload } from "@/lib/queue/payload-crypto";
import { getWebhookIngressDatabase } from "@/lib/webhook-ingress-db";
import type { NormalizedWhatsAppMessage, NormalizedWhatsAppStatusUpdate } from "@/types/api";

export type NormalizedWebhookPayload = { messages: NormalizedWhatsAppMessage[]; statusUpdates: NormalizedWhatsAppStatusUpdate[]; eventObject: string };

export async function persistWebhookEvent(input: { rawBody: Uint8Array; payload: NormalizedWebhookPayload }) {
  const fingerprint = createHash("sha256").update(input.rawBody).digest("hex");
  const eventId = randomUUID();
  const phoneNumberIds = [...new Set([...input.payload.messages.map((item) => item.phoneNumberId), ...input.payload.statusUpdates.map((item) => item.phoneNumberId)])];
  const encrypted = encryptQueuePayload(input.payload);
  const [event] = await getWebhookIngressDatabase().$queryRaw<Array<{ event_id: string; duplicate: boolean }>>(Prisma.sql`
    SELECT event_id, duplicate FROM public.ingest_meta_webhook(
      ${eventId}, ${fingerprint}, ${input.payload.eventObject}, ${phoneNumberIds}, ${input.payload.messages.length},
      ${input.payload.statusUpdates.length}, ${encrypted.payloadCiphertext}, ${encrypted.payloadIv}, ${encrypted.payloadAuthTag}
    )
  `);
  return { duplicate: event.duplicate, eventId: event.duplicate ? null : event.event_id };
}
