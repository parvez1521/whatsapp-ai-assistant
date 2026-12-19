import type { Prisma, WhatsAppTemplateStatus } from "@/generated/prisma/client";
import { env } from "@/lib/env";
import type { DatabaseTransaction } from "@/lib/database/client";
import { decryptWhatsAppToken } from "@/lib/whatsapp/credential-service";

export type MetaTemplateItem = {
  id: string;
  name: string;
  language: string;
  category: string;
  status: "APPROVED" | "PENDING" | "REJECTED" | "PAUSED" | "DISABLED";
  components: unknown[];
  rejected_reason?: string | null;
};

export type MetaTemplatePage = {
  data: MetaTemplateItem[];
  nextCursor?: string | null;
};

export interface MetaTemplateClient {
  listTemplates(input: {
    wabaId: string;
    accessToken: string;
    after?: string | null;
  }): Promise<MetaTemplatePage>;
}

export class MetaTemplateApiError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
    this.name = "MetaTemplateApiError";
  }
}

export const metaGraphTemplateClient: MetaTemplateClient = {
  async listTemplates({ wabaId, accessToken, after }) {
    const version = env.META_GRAPH_API_VERSION || "v27.0";
    const params = new URLSearchParams({
      fields: "id,name,language,category,status,components,rejected_reason",
      limit: "100",
    });
    if (after) params.set("after", after);

    const url = `https://graph.facebook.com/${version}/${encodeURIComponent(wabaId)}/message_templates?${params.toString()}`;
    const response = await fetch(url, {
      method: "GET",
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });

    const payload = (await response.json().catch(() => null)) as {
      data?: MetaTemplateItem[];
      paging?: { cursors?: { after?: string } };
      error?: { message?: string; code?: number };
    } | null;

    if (!response.ok || !payload || !Array.isArray(payload.data)) {
      throw new MetaTemplateApiError(
        payload?.error?.message || `Meta template API error (${response.status}).`,
        payload?.error?.code ? `meta_${payload.error.code}` : `http_${response.status}`,
      );
    }

    return {
      data: payload.data,
      nextCursor: payload.paging?.cursors?.after ?? null,
    };
  },
};

export type TemplateScopeContext = {
  organizationId: string;
  businessId: string;
};

export type TemplateStatusChange = {
  name: string;
  language: string;
  previousStatus: WhatsAppTemplateStatus | null;
  nextStatus: WhatsAppTemplateStatus;
};

export type SyncTemplatesResult =
  | {
      ok: true;
      channelId: string;
      syncedCount: number;
      markedMissing: number;
      statusChanges: TemplateStatusChange[];
    }
  | {
      ok: false;
      channelId: string;
      error: string;
      syncedCount: 0;
      markedMissing: 0;
      statusChanges: [];
    };

export async function listChannelTemplates(
  tx: DatabaseTransaction,
  context: TemplateScopeContext,
  channelId?: string,
) {
  return tx.whatsAppTemplate.findMany({
    where: {
      businessId: context.businessId,
      ...(channelId ? { channelId } : {}),
    },
    orderBy: [{ name: "asc" }, { language: "asc" }],
  });
}

export async function syncChannelTemplates(
  tx: DatabaseTransaction,
  context: TemplateScopeContext,
  input: {
    channelId: string;
    client?: MetaTemplateClient;
    now?: Date;
  },
): Promise<SyncTemplatesResult> {
  const now = input.now ?? new Date();
  const client = input.client ?? metaGraphTemplateClient;

  const channel = await tx.whatsAppChannel.findFirst({
    where: { id: input.channelId, businessId: context.businessId },
    select: {
      id: true,
      whatsappBusinessAccountId: true,
      encryptedAccessToken: true,
      encryptionIv: true,
      encryptionAuthTag: true,
      encryptionKeyVersion: true,
    },
  });

  if (!channel) {
    return {
      ok: false,
      channelId: input.channelId,
      error: "WhatsApp channel not found.",
      syncedCount: 0,
      markedMissing: 0,
      statusChanges: [],
    };
  }

  if (!channel.whatsappBusinessAccountId || !channel.encryptedAccessToken) {
    return {
      ok: false,
      channelId: channel.id,
      error: "Channel is missing WABA ID or encrypted access token.",
      syncedCount: 0,
      markedMissing: 0,
      statusChanges: [],
    };
  }

  let accessToken: string;
  try {
    accessToken = decryptWhatsAppToken({
      credential: {
        encryptedAccessToken: channel.encryptedAccessToken,
        encryptionIv: channel.encryptionIv,
        encryptionAuthTag: channel.encryptionAuthTag,
        encryptionKeyVersion: channel.encryptionKeyVersion,
      },
      channelId: channel.id,
      businessId: context.businessId,
    });
  } catch (error) {
    return {
      ok: false,
      channelId: channel.id,
      error: error instanceof Error ? error.message : "Unable to decrypt channel token.",
      syncedCount: 0,
      markedMissing: 0,
      statusChanges: [],
    };
  }

  const fetched: MetaTemplateItem[] = [];
  try {
    let cursor: string | null = null;
    for (let page = 0; page < 50; page += 1) {
      const result = await client.listTemplates({
        wabaId: channel.whatsappBusinessAccountId,
        accessToken,
        after: cursor,
      });
      fetched.push(...result.data);
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : "Meta template sync failed.";
    await tx.whatsAppTemplate.updateMany({
      where: { businessId: context.businessId, channelId: channel.id },
      data: { lastSyncError: errorMessage },
    });
    return {
      ok: false,
      channelId: channel.id,
      error: errorMessage,
      syncedCount: 0,
      markedMissing: 0,
      statusChanges: [],
    };
  }

  const existingRows = await tx.whatsAppTemplate.findMany({
    where: { businessId: context.businessId, channelId: channel.id },
    select: { id: true, name: true, language: true, status: true },
  });
  const existingByKey = new Map(existingRows.map((r) => [`${r.name}::${r.language}`, r]));
  const seenKeys = new Set<string>();
  const statusChanges: TemplateStatusChange[] = [];

  for (const item of fetched) {
    const key = `${item.name}::${item.language}`;
    seenKeys.add(key);
    const prev = existingByKey.get(key);
    if (!prev || prev.status !== item.status) {
      statusChanges.push({
        name: item.name,
        language: item.language,
        previousStatus: prev?.status ?? null,
        nextStatus: item.status,
      });
    }

    await tx.whatsAppTemplate.upsert({
      where: {
        businessId_channelId_name_language: {
          businessId: context.businessId,
          channelId: channel.id,
          name: item.name,
          language: item.language,
        },
      },
      create: {
        organizationId: context.organizationId,
        businessId: context.businessId,
        channelId: channel.id,
        wabaId: channel.whatsappBusinessAccountId,
        metaTemplateId: item.id,
        name: item.name,
        language: item.language,
        category: item.category,
        status: item.status,
        components: item.components as Prisma.InputJsonValue,
        rejectionReason: item.rejected_reason ?? null,
        lastSyncedAt: now,
        lastSyncError: null,
      },
      update: {
        wabaId: channel.whatsappBusinessAccountId,
        metaTemplateId: item.id,
        category: item.category,
        status: item.status,
        components: item.components as Prisma.InputJsonValue,
        rejectionReason: item.rejected_reason ?? null,
        lastSyncedAt: now,
        lastSyncError: null,
      },
    });
  }

  let markedMissing = 0;
  for (const prev of existingRows) {
    const key = `${prev.name}::${prev.language}`;
    if (!seenKeys.has(key) && prev.status !== "MISSING") {
      await tx.whatsAppTemplate.update({
        where: { id: prev.id },
        data: { status: "MISSING", lastSyncedAt: now, lastSyncError: null },
      });
      markedMissing += 1;
      statusChanges.push({
        name: prev.name,
        language: prev.language,
        previousStatus: prev.status,
        nextStatus: "MISSING",
      });
    }
  }

  return {
    ok: true,
    channelId: channel.id,
    syncedCount: fetched.length,
    markedMissing,
    statusChanges,
  };
}
