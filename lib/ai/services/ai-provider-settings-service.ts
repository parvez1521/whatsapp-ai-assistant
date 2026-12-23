import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantBusinessScope } from "@/lib/database/tenant-authorization";
import { env } from "@/lib/env";
import { FREE_MODEL_CATALOG, EXCLUDED_PROVIDERS_NOTE, getFreeProvider } from "@/lib/ai/providers/free-model-catalog";
import { decryptProviderApiKey, encryptProviderApiKey } from "@/lib/ai/providers/provider-key-crypto";
import type { OrgProviderSetting } from "@/lib/ai/providers/provider-chain";
import type { AIProviderSettingInput } from "@/lib/validation/ai-provider-settings";

/** Platform env keys by catalog env var name. Values never leave the server. */
export function platformEnvKeys(): Record<string, string | undefined> {
  return {
    GEMINI_API_KEY: env.GEMINI_API_KEY || undefined,
    GROQ_API_KEY: env.GROQ_API_KEY || undefined,
    OPENROUTER_API_KEY: env.OPENROUTER_API_KEY || undefined,
    SAMBANOVA_API_KEY: env.SAMBANOVA_API_KEY || undefined,
    CEREBRAS_API_KEY: env.CEREBRAS_API_KEY || undefined,
    NVIDIA_API_KEY: env.NVIDIA_API_KEY || undefined,
  };
}

/** Org settings with decrypted keys, for the orchestrator chain only. */
export async function loadOrgProviderSettings(
  tx: DatabaseTransaction,
  context: TenantBusinessScope,
): Promise<OrgProviderSetting[]> {
  const rows = await tx.aiProviderSetting.findMany({
    where: { organizationId: context.organizationId },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
  });
  return rows.map((row) => {
    let apiKey: string | null = null;
    if (row.encryptedApiKey) {
      try {
        apiKey = decryptProviderApiKey({
          credential: row,
          organizationId: context.organizationId,
          provider: row.provider,
        });
      } catch {
        apiKey = null; // Undecryptable key: provider is skipped, chain falls through.
      }
    }
    return {
      provider: row.provider,
      model: row.model,
      enabled: row.enabled,
      priority: row.priority,
      apiKey,
      hasStoredKey: Boolean(row.encryptedApiKey),
    };
  });
}

export type AIProviderSettingView = {
  provider: string;
  model: string;
  enabled: boolean;
  priority: number;
  /** Whether an org key is stored. The key itself is never returned. */
  keyConfigured: boolean;
  keySource: "organization" | "environment" | "server" | "none";
};

/** Catalog + org state for the settings UI. Contains no key material. */
export async function getAIProviderSettingsView(tx: DatabaseTransaction, context: TenantBusinessScope) {
  const rows = await tx.aiProviderSetting.findMany({
    where: { organizationId: context.organizationId },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
  });
  const envKeys = platformEnvKeys();
  const cloudflareConfigured = Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN);
  const settings: AIProviderSettingView[] = rows.map((row) => {
    const info = getFreeProvider(row.provider);
    const keyConfigured = Boolean(row.encryptedApiKey);
    return {
      provider: row.provider,
      model: row.model,
      enabled: row.enabled,
      priority: row.priority,
      keyConfigured,
      keySource: keyConfigured
        ? "organization"
        : row.provider === "cloudflare"
          ? cloudflareConfigured
            ? "server"
            : "none"
          : info?.envKeyName && envKeys[info.envKeyName]
            ? "environment"
            : "none",
    };
  });
  return {
    catalog: FREE_MODEL_CATALOG,
    excludedProvidersNote: EXCLUDED_PROVIDERS_NOTE,
    settings,
    cloudflare: { configured: cloudflareConfigured, model: env.CLOUDFLARE_AI_TEXT_MODEL },
    environmentProviders: FREE_MODEL_CATALOG.filter(
      (info) => info.envKeyName && envKeys[info.envKeyName],
    ).map((info) => info.id),
  };
}

export async function upsertAIProviderSetting(
  tx: DatabaseTransaction,
  context: TenantBusinessScope,
  input: AIProviderSettingInput,
): Promise<AIProviderSettingView> {
  const info = getFreeProvider(input.provider);
  const keyFields =
    input.apiKey && !info?.serverManagedKey
      ? encryptProviderApiKey({ apiKey: input.apiKey, organizationId: context.organizationId, provider: input.provider })
      : input.clearKey
        ? { encryptedApiKey: null, encryptionIv: null, encryptionAuthTag: null, encryptionKeyVersion: null }
        : {};
  const row = await tx.aiProviderSetting.upsert({
    where: {
      organizationId_provider_model: {
        organizationId: context.organizationId,
        provider: input.provider,
        model: input.model,
      },
    },
    create: {
      organizationId: context.organizationId,
      provider: input.provider,
      model: input.model,
      enabled: input.enabled,
      priority: input.priority,
      ...keyFields,
    },
    update: { enabled: input.enabled, priority: input.priority, ...keyFields },
  });
  return {
    provider: row.provider,
    model: row.model,
    enabled: row.enabled,
    priority: row.priority,
    keyConfigured: Boolean(row.encryptedApiKey),
    keySource: row.encryptedApiKey ? "organization" : input.provider === "cloudflare" ? "server" : "none",
  };
}

export async function deleteAIProviderSetting(
  tx: DatabaseTransaction,
  context: TenantBusinessScope,
  input: { provider: string; model: string },
): Promise<boolean> {
  const result = await tx.aiProviderSetting.deleteMany({
    where: { organizationId: context.organizationId, provider: input.provider, model: input.model },
  });
  return result.count > 0;
}
