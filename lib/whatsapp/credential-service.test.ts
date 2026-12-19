import { describe, expect, it } from "vitest";

import {
  decryptWhatsAppToken,
  encryptWhatsAppToken,
  maskWhatsAppTokenReference,
  WhatsAppCredentialError,
} from "@/lib/whatsapp/credential-service";

const keyA = "a1".repeat(32);
const keyB = "b2".repeat(32);
const tenant = { channelId: "channel-a", businessId: "business-a" };

describe("WhatsApp access-token encryption", () => {
  it("encrypts and decrypts with AES-256-GCM and uses a fresh IV each time", () => {
    const first = encryptWhatsAppToken({ ...tenant, token: "EAAB-secret-token", key: keyA });
    const second = encryptWhatsAppToken({ ...tenant, token: "EAAB-secret-token", key: keyA });

    expect(first.encryptedAccessToken).not.toContain("EAAB-secret-token");
    expect(first.encryptionIv).not.toBe(second.encryptionIv);
    expect(first.encryptionKeyVersion).toBe(1);
    expect(decryptWhatsAppToken({ ...tenant, credential: first, key: keyA })).toBe("EAAB-secret-token");
  });

  it("rejects missing or malformed encryption keys", () => {
    expect(() => encryptWhatsAppToken({ ...tenant, token: "token", key: "bad" })).toThrow(WhatsAppCredentialError);
    expect(() => decryptWhatsAppToken({ ...tenant, credential: encryptWhatsAppToken({ ...tenant, token: "token", key: keyA }), key: keyB })).toThrow(WhatsAppCredentialError);
  });

  it("rejects corrupted ciphertext and altered authentication data", () => {
    const encrypted = encryptWhatsAppToken({ ...tenant, token: "EAAB-secret-token", key: keyA });
    const corrupted = { ...encrypted, encryptedAccessToken: `00${encrypted.encryptedAccessToken.slice(2)}` };
    expect(() => decryptWhatsAppToken({ ...tenant, credential: corrupted, key: keyA })).toThrow(WhatsAppCredentialError);
    expect(() => decryptWhatsAppToken({ ...tenant, credential: encrypted, channelId: "channel-b", key: keyA })).toThrow(WhatsAppCredentialError);
    expect(() => decryptWhatsAppToken({ ...tenant, credential: encrypted, businessId: "business-b", key: keyA })).toThrow(WhatsAppCredentialError);
  });

  it("uses a token-free credential reference for UI", () => {
    expect(maskWhatsAppTokenReference(true)).toBe("Access token stored securely");
    expect(maskWhatsAppTokenReference(false)).toBe("No access token stored");
  });
});
