import crypto from "node:crypto";

import { env } from "@/lib/env";
import { logger } from "@/lib/logging/logger";
import { whatsappWebhookSchema } from "@/lib/validation/webhook";
import type { NormalizedWhatsAppMessage, NormalizedWhatsAppStatusUpdate } from "@/types/api";

function dateFromEpoch(timestamp?: string) {
  if (!timestamp) return undefined;
  const value = Number(timestamp);
  if (!Number.isSafeInteger(value) || value <= 0) return undefined;
  const result = new Date(value * 1000);
  return Number.isNaN(result.getTime()) ? undefined : result;
}

export function verifyWhatsAppSignature(
  rawBody: Uint8Array,
  signatureHeader: string | null,
  appSecret: string = env.META_APP_SECRET,
) {
  // This marker is accepted only inside the test runner; it is never a deployment bypass.
  if (process.env.NODE_ENV === "test" && signatureHeader === "test:mock") return true;

  if (!appSecret || !signatureHeader || !/^sha256=[a-f0-9]{64}$/.test(signatureHeader)) {
    return false;
  }

  const provided = Buffer.from(signatureHeader.slice("sha256=".length), "hex");
  const expected = crypto.createHmac("sha256", appSecret).update(Buffer.from(rawBody)).digest();

  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

export function normalizeWhatsAppMessages(payload: unknown): {
  messages: NormalizedWhatsAppMessage[];
  statusUpdates: NormalizedWhatsAppStatusUpdate[];
  eventObject: string;
} {
  const parsed = whatsappWebhookSchema.parse(payload);

  const messages: NormalizedWhatsAppMessage[] = [];
  const statusUpdates: NormalizedWhatsAppStatusUpdate[] = [];

  for (const entry of parsed.entry) {
    for (const change of entry.changes) {
      const phoneNumberId = change.value.metadata?.phone_number_id;

      if (change.value.statuses?.length) {
        for (const status of change.value.statuses) {
          if (phoneNumberId) {
            statusUpdates.push({
              phoneNumberId,
              externalMessageId: status.id,
              ...(status.recipient_id ? { recipientPhone: status.recipient_id } : {}),
              status: status.status,
              providerTimestamp: dateFromEpoch(status.timestamp),
              errorCode: status.errors?.[0]?.code,
            });
          }
        }
      }

      if (!phoneNumberId || !change.value.messages?.length) {
        continue;
      }

      const contactsByWaId = new Map(
        (change.value.contacts ?? []).map((contact) => [contact.wa_id, contact.profile?.name ?? null]),
      );

      for (const message of change.value.messages) {
        const text = message.text?.body?.trim() ?? "";
        if (message.type !== "text" || !text) {
          logger.warn({ type: message.type }, "Skipping unsupported inbound WhatsApp message.");
          continue;
        }

        messages.push({
          phoneNumberId,
          customerPhone: message.from,
          customerName: contactsByWaId.get(message.from) ?? null,
          externalMessageId: message.id,
          messageType: message.type,
          text,
          providerTimestamp: dateFromEpoch(message.timestamp),
        });
      }
    }
  }

  return {
    messages,
    statusUpdates,
    eventObject: parsed.object,
  };
}
