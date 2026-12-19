import { randomUUID } from "node:crypto";
import { Prisma, WhatsAppConnectionStatus } from "@/generated/prisma/client";
import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantContext, WorkerTenantContext } from "@/lib/database/tenant-authorization";
import { decryptWhatsAppToken, encryptWhatsAppToken, WhatsAppCredentialError } from "@/lib/whatsapp/credential-service";
import { metaCloudApi } from "@/lib/whatsapp/providers/meta-cloud-api";

export class WhatsAppChannelError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); this.name = "WhatsAppChannelError"; }
}

export const safeWhatsAppChannelSelect = {
  id: true, businessId: true, provider: true, displayName: true, phoneNumberId: true,
  whatsappBusinessAccountId: true, displayPhoneNumber: true, verifiedName: true,
  connectionStatus: true, lastVerifiedAt: true, lastErrorCode: true,
} satisfies Prisma.WhatsAppChannelSelect;

export const credentialChannelSelect = {
  ...safeWhatsAppChannelSelect, encryptedAccessToken: true, encryptionIv: true,
  encryptionAuthTag: true, encryptionKeyVersion: true,
} satisfies Prisma.WhatsAppChannelSelect;

export type CredentialChannel = Prisma.WhatsAppChannelGetPayload<{ select: typeof credentialChannelSelect }>;

export function toPublicWhatsAppChannel<T extends {
  encryptedAccessToken?: string | null; encryptionIv?: string | null;
  encryptionAuthTag?: string | null; encryptionKeyVersion?: number | null;
}>(channel: T) {
  const publicChannel = { ...channel };
  delete publicChannel.encryptedAccessToken;
  delete publicChannel.encryptionIv;
  delete publicChannel.encryptionAuthTag;
  delete publicChannel.encryptionKeyVersion;
  return { ...publicChannel, hasStoredCredential: Boolean(channel.encryptedAccessToken) };
}

export async function listWhatsAppChannels(tx: DatabaseTransaction, context: TenantContext) {
  const channels = await tx.whatsAppChannel.findMany({ where: { businessId: context.businessId }, orderBy: { createdAt: "asc" }, select: credentialChannelSelect });
  return channels.map(toPublicWhatsAppChannel);
}

export async function getConnectChannelId(tx: DatabaseTransaction, context: TenantContext, phoneNumberId: string) {
  const existing = await tx.whatsAppChannel.findFirst({ where: { phoneNumberId, businessId: context.businessId }, select: { id: true } });
  return existing?.id ?? randomUUID();
}

export async function getTenantChannelCredential(tx: DatabaseTransaction, context: TenantContext, channelId: string) {
  return tx.whatsAppChannel.findFirst({ where: { id: channelId, businessId: context.businessId }, select: credentialChannelSelect });
}

export async function getWorkerChannelCredential(tx: DatabaseTransaction, context: WorkerTenantContext) {
  return tx.whatsAppChannel.findFirst({ where: { id: context.channelId, businessId: context.businessId, connectionStatus: "CONNECTED" }, select: credentialChannelSelect });
}

export async function verifyWhatsAppCredentials(input: { phoneNumberId: string; wabaId: string; accessToken: string }) {
  const result = await metaCloudApi.verifyChannel(input);
  if (!result.ok) {
    if (result.errorCode === "phone_number_not_in_expected_waba") throw new WhatsAppChannelError("That phone number is not part of the selected WhatsApp Business Account.", 422, result.errorCode);
    throw new WhatsAppChannelError("Meta could not verify these WhatsApp credentials. Check the IDs, token, and permissions.", 422, result.errorCode);
  }
  return result.phoneNumber;
}

export async function persistConnectedChannel(tx: DatabaseTransaction, context: TenantContext, input: {
  channelId: string;
  displayName?: string;
  phoneNumberId: string;
  whatsappBusinessAccountId: string;
  accessToken: string;
  verified: { displayPhoneNumber?: string | null; verifiedName?: string | null };
}) {
  const encrypted = encryptWhatsAppToken({ token: input.accessToken, channelId: input.channelId, businessId: context.businessId });
  const data = {
    provider: "META_CLOUD_API" as const, displayName: input.displayName?.trim() || null,
    phoneNumberId: input.phoneNumberId, whatsappBusinessAccountId: input.whatsappBusinessAccountId,
    displayPhoneNumber: input.verified.displayPhoneNumber ?? null, verifiedName: input.verified.verifiedName ?? null,
    ...encrypted, connectionStatus: "CONNECTED" as const, lastVerifiedAt: new Date(), lastErrorCode: null,
  };
  try {
    const current = await tx.whatsAppChannel.findFirst({ where: { id: input.channelId, businessId: context.businessId }, select: { id: true } });
    if (current) return await tx.whatsAppChannel.update({ where: { id: current.id }, data, select: credentialChannelSelect });
    return await tx.whatsAppChannel.create({ data: { id: input.channelId, businessId: context.businessId, ...data }, select: credentialChannelSelect });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new WhatsAppChannelError("That phone number ID is unavailable.", 409, "phone_number_id_unavailable");
    throw error;
  }
}

export async function verifiedStoredChannel(channel: CredentialChannel) {
  if (!channel.encryptedAccessToken || !channel.encryptionIv || !channel.encryptionAuthTag || !channel.encryptionKeyVersion) {
    throw new WhatsAppChannelError("Add valid credentials before verifying this channel.", 409, "credentials_missing");
  }
  if (!channel.whatsappBusinessAccountId) throw new WhatsAppChannelError("Add the WhatsApp Business Account ID before verifying this channel.", 409, "waba_id_missing");
  let accessToken: string;
  try {
    accessToken = decryptWhatsAppToken({ credential: channel, channelId: channel.id, businessId: channel.businessId });
  } catch (error) {
    if (error instanceof WhatsAppCredentialError) throw new WhatsAppChannelError("The stored credentials cannot be opened. Update the access token.", 409, "credentials_unavailable");
    throw error;
  }
  return verifyWhatsAppCredentials({ phoneNumberId: channel.phoneNumberId, wabaId: channel.whatsappBusinessAccountId, accessToken });
}

export async function updateVerifiedChannel(tx: DatabaseTransaction, context: TenantContext, channelId: string, verified: { displayPhoneNumber?: string | null; verifiedName?: string | null }) {
  const current = await tx.whatsAppChannel.findFirst({ where: { id: channelId, businessId: context.businessId }, select: { displayPhoneNumber: true, verifiedName: true } });
  if (!current) throw new WhatsAppChannelError("WhatsApp channel not found.", 404, "channel_not_found");
  return tx.whatsAppChannel.update({ where: { id: channelId }, data: {
    displayPhoneNumber: verified.displayPhoneNumber ?? current.displayPhoneNumber,
    verifiedName: verified.verifiedName ?? current.verifiedName,
    connectionStatus: "CONNECTED", lastVerifiedAt: new Date(), lastErrorCode: null,
  }, select: credentialChannelSelect });
}

export async function markChannelVerificationError(tx: DatabaseTransaction, context: TenantContext, channelId: string, errorCode: string) {
  await tx.whatsAppChannel.updateMany({ where: { id: channelId, businessId: context.businessId }, data: { connectionStatus: "ERROR", lastErrorCode: errorCode } });
}

export async function persistChannelCredentials(tx: DatabaseTransaction, context: TenantContext, channelId: string, input: {
  displayName?: string; phoneNumberId: string; whatsappBusinessAccountId: string; accessToken: string;
  verified: { displayPhoneNumber?: string | null; verifiedName?: string | null };
}) {
  const channel = await getTenantChannelCredential(tx, context, channelId);
  if (!channel) throw new WhatsAppChannelError("WhatsApp channel not found.", 404, "channel_not_found");
  try {
    const encrypted = encryptWhatsAppToken({ token: input.accessToken, channelId, businessId: context.businessId });
    return await tx.whatsAppChannel.update({ where: { id: channel.id }, data: {
      ...(input.displayName !== undefined ? { displayName: input.displayName.trim() || null } : {}),
      phoneNumberId: input.phoneNumberId, whatsappBusinessAccountId: input.whatsappBusinessAccountId, ...encrypted,
      displayPhoneNumber: input.verified.displayPhoneNumber ?? channel.displayPhoneNumber,
      verifiedName: input.verified.verifiedName ?? channel.verifiedName,
      connectionStatus: "CONNECTED", lastVerifiedAt: new Date(), lastErrorCode: null,
    }, select: credentialChannelSelect });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new WhatsAppChannelError("That phone number ID is unavailable.", 409, "phone_number_id_unavailable");
    throw error;
  }
}

export async function disconnectWhatsAppChannel(tx: DatabaseTransaction, context: TenantContext, channelId: string) {
  const channel = await getTenantChannelCredential(tx, context, channelId);
  if (!channel) throw new WhatsAppChannelError("WhatsApp channel not found.", 404, "channel_not_found");
  return tx.whatsAppChannel.update({ where: { id: channel.id }, data: {
    encryptedAccessToken: null, encryptionIv: null, encryptionAuthTag: null, encryptionKeyVersion: null,
    connectionStatus: WhatsAppConnectionStatus.DISCONNECTED, lastErrorCode: null,
  }, select: credentialChannelSelect });
}

export async function sendWhatsAppTextMessageWithCredential({ channel, recipientPhone, text }: {
  channel: CredentialChannel; recipientPhone: string; text: string;
}) {
  if (channel.connectionStatus !== "CONNECTED" || !channel.encryptedAccessToken || !channel.encryptionIv || !channel.encryptionAuthTag || !channel.encryptionKeyVersion) {
    return { ok: false as const, messageId: null, errorCode: "channel_unavailable", ambiguous: false };
  }
  try {
    const accessToken = decryptWhatsAppToken({ credential: channel, channelId: channel.id, businessId: channel.businessId });
    return await metaCloudApi.sendTextMessage({ phoneNumberId: channel.phoneNumberId, recipientPhone, text }, accessToken);
  } catch {
    return { ok: false as const, messageId: null, errorCode: "credentials_unavailable", ambiguous: false };
  }
}

export async function sendWhatsAppTemplateMessageWithCredential({
  channel,
  recipientPhone,
  templateName,
  languageCode,
  components,
}: {
  channel: CredentialChannel;
  recipientPhone: string;
  templateName: string;
  languageCode: string;
  components: unknown[];
}) {
  if (channel.connectionStatus !== "CONNECTED" || !channel.encryptedAccessToken || !channel.encryptionIv || !channel.encryptionAuthTag || !channel.encryptionKeyVersion) {
    return { ok: false as const, messageId: null, errorCode: "channel_unavailable", ambiguous: false };
  }
  try {
    const accessToken = decryptWhatsAppToken({ credential: channel, channelId: channel.id, businessId: channel.businessId });
    return await metaCloudApi.sendTemplateMessage(
      { phoneNumberId: channel.phoneNumberId, recipientPhone, templateName, languageCode, components },
      accessToken,
    );
  } catch {
    return { ok: false as const, messageId: null, errorCode: "credentials_unavailable", ambiguous: false };
  }
}
