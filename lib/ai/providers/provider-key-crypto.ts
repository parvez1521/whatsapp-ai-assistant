import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { env } from "@/lib/env";

/**
 * AES-256-GCM encryption for per-organization AI provider API keys.
 * Same pattern as WhatsApp credential encryption, with its own AAD
 * prefix and organization+provider context so a ciphertext cannot be
 * replayed for another organization or provider.
 */

export type EncryptedProviderKey = {
  encryptedApiKey: string;
  encryptionIv: string;
  encryptionAuthTag: string;
  encryptionKeyVersion: number;
};

export type EncryptedProviderKeyFields = {
  encryptedApiKey: string | null;
  encryptionIv: string | null;
  encryptionAuthTag: string | null;
  encryptionKeyVersion: number | null;
};

export class ProviderKeyCryptoError extends Error {
  constructor(message = "AI provider key encryption is unavailable.") {
    super(message);
    this.name = "ProviderKeyCryptoError";
  }
}

const CURRENT_KEY_VERSION = 1;
const AAD_PREFIX = "ai-provider-key:v1";

function resolveKey(value?: string) {
  const candidate = value ?? (env.AI_PROVIDER_ENCRYPTION_KEY || env.WHATSAPP_CREDENTIAL_ENCRYPTION_KEY);
  if (!/^[a-f0-9]{64}$/i.test(candidate)) {
    throw new ProviderKeyCryptoError("AI provider key encryption key is missing or invalid.");
  }
  return Buffer.from(candidate, "hex");
}

function aadFor({ organizationId, provider }: { organizationId: string; provider: string }) {
  if (!organizationId || !provider) throw new ProviderKeyCryptoError("Provider key tenant context is required.");
  return Buffer.from(`${AAD_PREFIX}:${organizationId}:${provider}`, "utf8");
}

export function encryptProviderApiKey({
  apiKey,
  organizationId,
  provider,
  key,
}: {
  apiKey: string;
  organizationId: string;
  provider: string;
  key?: string;
}): EncryptedProviderKey {
  if (!apiKey.trim() || apiKey !== apiKey.trim()) throw new ProviderKeyCryptoError("API key is invalid.");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", resolveKey(key), iv);
  cipher.setAAD(aadFor({ organizationId, provider }));
  const ciphertext = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final()]);
  return {
    encryptedApiKey: ciphertext.toString("hex"),
    encryptionIv: iv.toString("hex"),
    encryptionAuthTag: cipher.getAuthTag().toString("hex"),
    encryptionKeyVersion: CURRENT_KEY_VERSION,
  };
}

export function decryptProviderApiKey({
  credential,
  organizationId,
  provider,
  key,
}: {
  credential: EncryptedProviderKeyFields;
  organizationId: string;
  provider: string;
  key?: string;
}): string {
  if (
    !credential.encryptedApiKey ||
    !credential.encryptionIv ||
    !credential.encryptionAuthTag ||
    credential.encryptionKeyVersion !== CURRENT_KEY_VERSION
  ) {
    throw new ProviderKeyCryptoError("Stored AI provider key is unavailable.");
  }
  if (!/^[a-f0-9]{24}$/i.test(credential.encryptionIv) || !/^[a-f0-9]{32}$/i.test(credential.encryptionAuthTag)) {
    throw new ProviderKeyCryptoError("Stored AI provider key is invalid.");
  }
  try {
    const decipher = createDecipheriv("aes-256-gcm", resolveKey(key), Buffer.from(credential.encryptionIv, "hex"));
    decipher.setAAD(aadFor({ organizationId, provider }));
    decipher.setAuthTag(Buffer.from(credential.encryptionAuthTag, "hex"));
    return Buffer.concat([
      decipher.update(Buffer.from(credential.encryptedApiKey, "hex")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new ProviderKeyCryptoError("Stored AI provider key could not be authenticated.");
  }
}
