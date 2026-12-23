import { FREE_MODEL_CATALOG, getFreeProvider } from "@/lib/ai/providers/free-model-catalog";

/** One organization row from AiProviderSetting, key already decrypted. */
export type OrgProviderSetting = {
  provider: string;
  model: string;
  enabled: boolean;
  priority: number;
  /** Decrypted org key, or null when the row only carries model/priority. */
  apiKey: string | null;
  hasStoredKey: boolean;
};

export type ProviderChainEntry = {
  provider: string;
  model: string;
  priority: number;
  /** Null only for Cloudflare, which uses the server account/token. */
  apiKey: string | null;
  source: "organization" | "environment" | "cloudflare-env";
};

export type ProviderChainEnv = {
  /** Platform keys by catalog env var name, e.g. { GEMINI_API_KEY: "..." }. */
  envKeys: Record<string, string | undefined>;
  cloudflareConfigured: boolean;
  cloudflareModel: string;
};

/**
 * Builds the ordered fallback chain:
 * 1. Organization settings (enabled, key present from org row or env),
 *    in their configured priority order.
 * 2. Environment-key providers the organization has not configured at
 *    all, at catalog priority with the catalog default model. A
 *    provider the org configured but disabled is NOT re-added from env.
 * 3. Cloudflare (server env) is always in the chain at its priority
 *    unless the organization explicitly disabled it; an org row can
 *    change its model/priority.
 * NVIDIA (trial/eval) only enters via an explicitly enabled org row.
 */
export function buildProviderChain(settings: OrgProviderSetting[], env: ProviderChainEnv): ProviderChainEntry[] {
  const entries: ProviderChainEntry[] = [];
  const configuredProviders = new Set(settings.map((setting) => setting.provider));

  for (const setting of settings) {
    const info = getFreeProvider(setting.provider);
    if (!info || !setting.enabled) continue;
    if (setting.provider === "cloudflare") {
      if (env.cloudflareConfigured) {
        entries.push({ provider: "cloudflare", model: setting.model, priority: setting.priority, apiKey: null, source: "organization" });
      }
      continue;
    }
    const apiKey = setting.apiKey?.trim() || (info.envKeyName ? env.envKeys[info.envKeyName]?.trim() : undefined);
    if (!apiKey) continue;
    entries.push({
      provider: setting.provider,
      model: setting.model,
      priority: setting.priority,
      apiKey,
      source: setting.apiKey?.trim() ? "organization" : "environment",
    });
  }

  for (const info of FREE_MODEL_CATALOG) {
    if (info.id === "cloudflare" || configuredProviders.has(info.id) || info.defaultDisabled) continue;
    const apiKey = info.envKeyName ? env.envKeys[info.envKeyName]?.trim() : undefined;
    if (!apiKey) continue;
    entries.push({ provider: info.id, model: info.models[0].id, priority: info.priority, apiKey, source: "environment" });
  }

  if (env.cloudflareConfigured && !configuredProviders.has("cloudflare")) {
    const info = getFreeProvider("cloudflare")!;
    entries.push({ provider: "cloudflare", model: env.cloudflareModel, priority: info.priority, apiKey: null, source: "cloudflare-env" });
  }

  const seen = new Set<string>();
  return entries
    .sort((a, b) => a.priority - b.priority || a.provider.localeCompare(b.provider) || a.model.localeCompare(b.model))
    .filter((entry) => {
      const key = `${entry.provider}:${entry.model}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}
