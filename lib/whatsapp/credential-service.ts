import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { env } from "@/lib/env";

export type EncryptedWhatsAppCredential = {
  encryptedAccessToken: string;
  encryptionIv: string;
  encryptionAuthTag: string;
  encryptionKeyVersion: number;
};

export type EncryptedCredentialFields = EncryptedWhatsAppCredential | {
  encryptedAccessToken: string | null;
  encryptionIv: string | null;
  encryptionAuthTag: string | null;
  encryptionKeyVersion: number | null;
};

export class WhatsAppCredentialError extends Error {
  constructor(message = "WhatsApp credential encryption is unavailable.") {
    super(message);
    this.name = "WhatsAppCredentialError";
  }
}

const CURRENT_KEY_VERSION = 1;
const AAD_PREFIX = "whatsapp-cloud-api:channel-token:v1";

function resolveKey(value = env.WHATSAPP_CREDENTIAL_ENCRYPTION_KEY) {
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    throw new WhatsAppCredentialError("WhatsApp credential encryption key is missing or invalid.");
  }
  return Buffer.from(value, "hex");
}

function aadFor({ channelId, businessId }: { channelId: string; businessId: string }) {
  if (!channelId || !businessId) throw new WhatsAppCredentialError("Credential tenant context is required.");
  return Buffer.from(`${AAD_PREFIX}:${businessId}:${channelId}`, "utf8");
}

export function encryptWhatsAppToken({
  token,
  channelId,
  businessId,
  key,
}: {
  token: string;
  channelId: string;
  businessId: string;
  key?: string;
}): EncryptedWhatsAppCredential {
  if (!token.trim() || token !== token.trim()) throw new WhatsAppCredentialError("Access token is invalid.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", resolveKey(key), iv);
  cipher.setAAD(aadFor({ channelId, businessId }));
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);

  return {
    encryptedAccessToken: ciphertext.toString("hex"),
    encryptionIv: iv.toString("hex"),
    encryptionAuthTag: cipher.getAuthTag().toString("hex"),
    encryptionKeyVersion: CURRENT_KEY_VERSION,
  };
}

export function decryptWhatsAppToken({
  credential,
  channelId,
  businessId,
  key,
}: {
  credential: EncryptedCredentialFields;
  channelId: string;
  businessId: string;
  key?: string;
}): string {
  if (
    !credential.encryptedAccessToken ||
    !credential.encryptionIv ||
    !credential.encryptionAuthTag ||
    credential.encryptionKeyVersion !== CURRENT_KEY_VERSION
  ) {
    throw new WhatsAppCredentialError("Stored WhatsApp credentials are unavailable.");
  }
  if (!/^[a-f0-9]{24}$/i.test(credential.encryptionIv) || !/^[a-f0-9]{32}$/i.test(credential.encryptionAuthTag)) {
    throw new WhatsAppCredentialError("Stored WhatsApp credentials are invalid.");
  }

  try {
    const decipher = createDecipheriv("aes-256-gcm", resolveKey(key), Buffer.from(credential.encryptionIv, "hex"));
    decipher.setAAD(aadFor({ channelId, businessId }));
    decipher.setAuthTag(Buffer.from(credential.encryptionAuthTag, "hex"));
    return Buffer.concat([
      decipher.update(Buffer.from(credential.encryptedAccessToken, "hex")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new WhatsAppCredentialError("Stored WhatsApp credentials could not be authenticated.");
  }
}

export function maskWhatsAppTokenReference(isConfigured: boolean) {
  return isConfigured ? "Access token stored securely" : "No access token stored";
}
