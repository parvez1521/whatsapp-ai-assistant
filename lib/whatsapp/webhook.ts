import crypto from "node:crypto";

import { env } from "@/lib/env";
import { logger } from "@/lib/logging/logger";
import { whatsappWebhookSchema } from "@/lib/validation/webhook";
import type { NormalizedWhatsAppMessage, NormalizedWhatsAppStatusUpdate } from "@/types/api";

type InboundMessageShape = {
  type: string;
  audio?: { voice?: boolean };
  image?: { caption?: string };
  video?: { caption?: string };
  document?: { caption?: string; filename?: string };
  location?: { name?: string; address?: string };
  contacts?: Array<{ name?: { formatted_name?: string } }>;
  reaction?: { emoji?: string };
};

/**
 * Non-text inbound (voice note, photo, location, ...) must never be silently
 * dropped: it is recorded in the inbox with a placeholder, the customer gets a
 * polite acknowledgement, and the conversation is handed to a human.
 */
export function describeNonTextMessage(
  message: InboundMessageShape,
): { kind: string; placeholder: string; ackText: string } | null {
  const caption = (value?: string) => (value?.trim() ? `: ${value.trim()}` : "");
  switch (message.type) {
    case "audio":
      return message.audio?.voice
        ? { kind: "voice_note", placeholder: "[Voice note]", ackText: "Voice note mil gaya hai, dhanyavaad. Hamari team sunkar jald hi reply karegi." }
        : { kind: "audio", placeholder: "[Audio message]", ackText: "Audio message mil gaya hai. Hamari team sunkar jald hi reply karegi." };
    case "image":
      return { kind: "image", placeholder: `[Photo${caption(message.image?.caption)}]`, ackText: "Photo mil gayi hai, dhanyavaad. Hamari team dekhkar jald hi reply karegi." };
    case "video":
      return { kind: "video", placeholder: `[Video${caption(message.video?.caption)}]`, ackText: "Video mil gaya hai, dhanyavaad. Hamari team dekhkar jald hi reply karegi." };
    case "document":
      return {
        kind: "document",
        placeholder: `[Document${message.document?.filename ? `: ${message.document.filename}` : ""}${caption(message.document?.caption)}]`,
        ackText: "Document mil gaya hai, dhanyavaad. Hamari team dekhkar jald hi reply karegi.",
      };
    case "sticker":
      return { kind: "sticker", placeholder: "[Sticker]", ackText: "Message mil gaya hai. Kuch help chahiye to likh kar bhej dijiye, team jald reply karegi." };
    case "location": {
      const label = message.location?.name?.trim() || message.location?.address?.trim();
      return { kind: "location", placeholder: `[Location${label ? `: ${label}` : ""}]`, ackText: "Location mil gayi hai, dhanyavaad. Hamari team jald hi reply karegi." };
    }
    case "contacts": {
      const name = message.contacts?.[0]?.name?.formatted_name?.trim();
      return { kind: "contact_card", placeholder: `[Contact card${name ? `: ${name}` : ""}]`, ackText: "Contact details mil gayi hain, dhanyavaad. Hamari team jald hi reply karegi." };
    }
    case "reaction":
      return { kind: "reaction", placeholder: `[Reaction${message.reaction?.emoji ? `: ${message.reaction.emoji}` : ""}]`, ackText: "Message mil gaya hai. Kuch help chahiye to likh kar bhej dijiye, team jald reply karegi." };
    default:
      return null;
  }
}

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
        const base = {
          phoneNumberId,
          customerPhone: message.from,
          customerName: contactsByWaId.get(message.from) ?? null,
          externalMessageId: message.id,
          messageType: message.type,
          providerTimestamp: dateFromEpoch(message.timestamp),
        };
        const text = message.text?.body?.trim() ?? "";
        if (message.type === "text" && text) {
          messages.push({ ...base, text });
          continue;
        }

        // Interactive button/list replies and template quick-reply buttons carry
        // customer intent as text — route them through the normal AI flow.
        const interactiveText = (
          message.interactive?.button_reply?.title ??
          message.interactive?.list_reply?.title ??
          message.button?.text ??
          ""
        ).trim();
        if ((message.type === "interactive" || message.type === "button") && interactiveText) {
          messages.push({ ...base, text: interactiveText });
          continue;
        }

        const media = describeNonTextMessage(message);
        if (media) {
          messages.push({ ...base, text: media.placeholder, mediaKind: media.kind, ackText: media.ackText });
          continue;
        }

        logger.warn({ type: message.type }, "Skipping unsupported inbound WhatsApp message.");
      }
    }
  }

  return {
    messages,
    statusUpdates,
    eventObject: parsed.object,
  };
}
