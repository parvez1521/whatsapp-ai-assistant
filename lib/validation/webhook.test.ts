import crypto from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { whatsappWebhookSchema } from "@/lib/validation/webhook";
import { verifyWhatsAppSignature } from "@/lib/whatsapp/webhook";

describe("whatsappWebhookSchema", () => {
  it("accepts a valid message webhook payload", () => {
    const parsed = whatsappWebhookSchema.safeParse({
      object: "whatsapp_business_account",
      entry: [
        {
          changes: [
            {
              value: {
                metadata: {
                  phone_number_id: "12345",
                },
                contacts: [
                  {
                    wa_id: "15550111",
                    profile: {
                      name: "Emily",
                    },
                  },
                ],
                messages: [
                  {
                    id: "wamid.123",
                    from: "15550111",
                    type: "text",
                    text: {
                      body: "Do you do whitening?",
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    expect(parsed.success).toBe(true);
  });

  it("rejects payloads without entry data", () => {
    const parsed = whatsappWebhookSchema.safeParse({
      object: "whatsapp_business_account",
    });

    expect(parsed.success).toBe(false);
  });
});

describe("verifyWhatsAppSignature", () => {
  const secret = "meta-test-secret";
  const body = Buffer.from('{"entry":[{"id":"123"}]}', "utf8");
  const signatureFor = (bytes: Uint8Array) =>
    `sha256=${crypto.createHmac("sha256", secret).update(bytes).digest("hex")}`;

  afterEach(() => vi.unstubAllEnvs());

  it("accepts a valid signature for the exact raw request bytes", () => {
    expect(verifyWhatsAppSignature(body, signatureFor(body), secret)).toBe(true);
  });

  it("rejects an invalid signature", () => {
    expect(verifyWhatsAppSignature(body, `sha256=${"0".repeat(64)}`, secret)).toBe(false);
  });

  it("rejects a missing signature", () => {
    expect(verifyWhatsAppSignature(body, null, secret)).toBe(false);
  });

  it("rejects a missing app secret", () => {
    expect(verifyWhatsAppSignature(body, signatureFor(body), "")).toBe(false);
  });

  it.each(["sha256=abc", "sha1=bad", "sha256=Z".padEnd(71, "0"), "test:mock"]) (
    "rejects malformed signature %s outside explicit test mode",
    (signature) => {
      vi.stubEnv("NODE_ENV", "production");
      expect(verifyWhatsAppSignature(body, signature, secret)).toBe(false);
    },
  );

  it("rejects a signature when the body bytes change", () => {
    const changedBody = Buffer.from('{"entry":[{"id":"124"}]}', "utf8");
    expect(verifyWhatsAppSignature(changedBody, signatureFor(body), secret)).toBe(false);
  });

  it("accepts an explicit mock marker only in the test runtime", () => {
    vi.stubEnv("NODE_ENV", "test");
    expect(verifyWhatsAppSignature(body, "test:mock", "")).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(verifyWhatsAppSignature(body, "test:mock", secret)).toBe(false);
  });
});
