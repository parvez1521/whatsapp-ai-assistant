import { describe, expect, it } from "vitest";

import { describeNonTextMessage, normalizeWhatsAppMessages } from "@/lib/whatsapp/webhook";

function payload(message: Record<string, unknown>) {
  return {
    object: "whatsapp_business_account",
    entry: [{
      changes: [{
        value: {
          metadata: { phone_number_id: "123" },
          contacts: [{ wa_id: "919999999999", profile: { name: "Test" } }],
          messages: [{ id: "wamid.1", from: "919999999999", timestamp: "1766000000", ...message }],
        },
      }],
    }],
  };
}

describe("normalizeWhatsAppMessages non-text inbound", () => {
  it("keeps plain text in the AI flow without media flags", () => {
    const { messages } = normalizeWhatsAppMessages(payload({ type: "text", text: { body: "haircut price?" } }));
    expect(messages).toHaveLength(1);
    expect(messages[0].text).toBe("haircut price?");
    expect(messages[0].mediaKind).toBeUndefined();
  });

  it("records a voice note with placeholder, ack and media kind instead of dropping it", () => {
    const { messages } = normalizeWhatsAppMessages(payload({ type: "audio", audio: { id: "a1", voice: true } }));
    expect(messages).toHaveLength(1);
    expect(messages[0].mediaKind).toBe("voice_note");
    expect(messages[0].text).toBe("[Voice note]");
    expect(messages[0].ackText).toContain("Voice note mil gaya");
  });

  it("records image/document/location with captions", () => {
    const image = normalizeWhatsAppMessages(payload({ type: "image", image: { id: "i1", caption: "ye wala style" } })).messages[0];
    expect(image.mediaKind).toBe("image");
    expect(image.text).toContain("ye wala style");

    const doc = normalizeWhatsAppMessages(payload({ type: "document", document: { id: "d1", filename: "report.pdf" } })).messages[0];
    expect(doc.mediaKind).toBe("document");
    expect(doc.text).toContain("report.pdf");

    const loc = normalizeWhatsAppMessages(payload({ type: "location", location: { latitude: 19.1, longitude: 72.9, name: "Home" } })).messages[0];
    expect(loc.mediaKind).toBe("location");
    expect(loc.text).toContain("Home");
  });

  it("routes interactive button/list replies and template buttons as text", () => {
    const button = normalizeWhatsAppMessages(payload({ type: "interactive", interactive: { type: "button_reply", button_reply: { id: "yes", title: "Haan, confirm" } } })).messages[0];
    expect(button.text).toBe("Haan, confirm");
    expect(button.mediaKind).toBeUndefined();

    const list = normalizeWhatsAppMessages(payload({ type: "interactive", interactive: { type: "list_reply", list_reply: { id: "s1", title: "Haircut" } } })).messages[0];
    expect(list.text).toBe("Haircut");

    const quick = normalizeWhatsAppMessages(payload({ type: "button", button: { text: "Reschedule", payload: "reschedule" } })).messages[0];
    expect(quick.text).toBe("Reschedule");
  });

  it("still drops truly unknown/empty message types", () => {
    expect(normalizeWhatsAppMessages(payload({ type: "order" })).messages).toHaveLength(0);
    expect(normalizeWhatsAppMessages(payload({ type: "text", text: { body: "  " } })).messages).toHaveLength(0);
    expect(describeNonTextMessage({ type: "order" })).toBeNull();
  });
});
