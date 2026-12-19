import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { env } from "@/lib/env";

const VERSION = "v1";

function key() {
  const master = env.WHATSAPP_CREDENTIAL_ENCRYPTION_KEY;
  if (!/^[a-f0-9]{64}$/i.test(master)) throw new Error("Queue encryption key is unavailable.");
  return createHash("sha256").update("webhook-queue-payload:v1:").update(master).digest();
}

export function encryptQueuePayload(payload: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), "utf8"), cipher.final()]);
  return { payloadCiphertext: `${VERSION}.${ciphertext.toString("base64url")}`, payloadIv: iv.toString("base64url"), payloadAuthTag: cipher.getAuthTag().toString("base64url") };
}

export function decryptQueuePayload<T>(input: { payloadCiphertext: string | null; payloadIv: string | null; payloadAuthTag: string | null }): T {
  if (!input.payloadCiphertext?.startsWith(`${VERSION}.`) || !input.payloadIv || !input.payloadAuthTag) throw new Error("Queue payload is unavailable.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(input.payloadIv, "base64url"));
  decipher.setAuthTag(Buffer.from(input.payloadAuthTag, "base64url"));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(input.payloadCiphertext.slice(VERSION.length + 1), "base64url")), decipher.final()]);
  return JSON.parse(plaintext.toString("utf8")) as T;
}
