import { z } from "zod";

import { env } from "@/lib/env";
import type { DatabaseTransaction } from "@/lib/database/client";
import { decryptWhatsAppToken } from "@/lib/whatsapp/credential-service";
import { syncChannelTemplates, type MetaTemplateClient } from "@/lib/whatsapp/template-sync-service";

export const createTemplateSchema = z.object({
  channelId: z.string().min(1),
  name: z.string().regex(/^[a-z0-9_]{1,512}$/, "Name must be lowercase letters, numbers and underscores."),
  category: z.enum(["UTILITY", "MARKETING", "AUTHENTICATION"]),
  language: z.string().regex(/^[a-z]{2}(_[A-Z]{2})?$/, "Use a language code like en_US or hi."),
  bodyText: z.string().trim().min(1).max(1024),
  footerText: z.string().trim().max(60).optional(),
  examples: z.array(z.string().trim().min(1).max(200)).max(10).default([]),
});

export type CreateTemplateInput = z.infer<typeof createTemplateSchema>;

/** Validate {{n}} placeholders are sequential from 1 and examples match. */
export function validateTemplateBody(bodyText: string, examples: string[]): string | null {
  const indices = [...bodyText.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
  const unique = [...new Set(indices)].sort((a, b) => a - b);
  for (let i = 0; i < unique.length; i += 1) {
    if (unique[i] !== i + 1) return `Placeholders must be sequential from {{1}}; found {{${unique[i]}}} out of order.`;
  }
  if (unique.length && examples.length !== unique.length) {
    return `Body has ${unique.length} placeholder(s) but ${examples.length} example(s) were given. Meta requires one example per placeholder.`;
  }
  if (/\{\{[^}]*\}\}/.test(bodyText.replace(/\{\{\d+\}\}/g, ""))) {
    return "Placeholders must look like {{1}}, {{2}} — no named variables.";
  }
  return null;
}

export function buildMetaTemplatePayload(input: CreateTemplateInput) {
  const body: Record<string, unknown> = { type: "BODY", text: input.bodyText };
  if (input.examples.length) body.example = { body_text: [input.examples] };
  const components: Array<Record<string, unknown>> = [body];
  if (input.footerText) components.push({ type: "FOOTER", text: input.footerText });
  return {
    name: input.name,
    category: input.category,
    language: input.language,
    allow_category_change: true,
    components,
  };
}

export interface MetaTemplateCreateClient {
  createTemplate(input: { wabaId: string; accessToken: string; payload: ReturnType<typeof buildMetaTemplatePayload> }): Promise<{ id: string; status: string; category: string }>;
}

export const metaGraphTemplateCreateClient: MetaTemplateCreateClient = {
  async createTemplate({ wabaId, accessToken, payload }) {
    const version = env.META_GRAPH_API_VERSION || "v27.0";
    const response = await fetch(`https://graph.facebook.com/${version}/${encodeURIComponent(wabaId)}/message_templates`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
    const data = (await response.json().catch(() => null)) as {
      id?: string; status?: string; category?: string;
      error?: { message?: string; code?: number };
    } | null;
    if (!response.ok || !data?.id) {
      throw new Error(data?.error?.message || `Meta template creation failed (${response.status}).`);
    }
    return { id: data.id, status: data.status ?? "PENDING", category: data.category ?? payload.category };
  },
};

export type CreateTemplateResult =
  | { ok: true; metaTemplateId: string; status: string; category: string; syncedCount: number }
  | { ok: false; error: string };

export async function createChannelTemplate(
  tx: DatabaseTransaction,
  context: { organizationId: string; businessId: string },
  input: CreateTemplateInput,
  clients: { createClient?: MetaTemplateCreateClient; syncClient?: MetaTemplateClient } = {},
): Promise<CreateTemplateResult> {
  const bodyError = validateTemplateBody(input.bodyText, input.examples);
  if (bodyError) return { ok: false, error: bodyError };

  const channel = await tx.whatsAppChannel.findFirst({
    where: { id: input.channelId, businessId: context.businessId },
    select: { id: true, whatsappBusinessAccountId: true, encryptedAccessToken: true, encryptionIv: true, encryptionAuthTag: true, encryptionKeyVersion: true },
  });
  if (!channel?.whatsappBusinessAccountId || !channel.encryptedAccessToken) {
    return { ok: false, error: "Channel is missing WABA ID or encrypted access token." };
  }

  let accessToken: string;
  try {
    accessToken = decryptWhatsAppToken({
      credential: channel,
      channelId: channel.id,
      businessId: context.businessId,
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Unable to decrypt channel token." };
  }

  const createClient = clients.createClient ?? metaGraphTemplateCreateClient;
  let created: { id: string; status: string; category: string };
  try {
    created = await createClient.createTemplate({
      wabaId: channel.whatsappBusinessAccountId,
      accessToken,
      payload: buildMetaTemplatePayload(input),
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Meta template creation failed." };
  }

  const sync = await syncChannelTemplates(tx, context, {
    channelId: channel.id,
    ...(clients.syncClient ? { client: clients.syncClient } : {}),
  });
  return {
    ok: true,
    metaTemplateId: created.id,
    status: created.status,
    category: created.category,
    syncedCount: sync.ok ? sync.syncedCount : 0,
  };
}
