import type { AIUsageSource, AIUsageStatus } from "@/generated/prisma/client";
import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantBusinessScope } from "@/lib/database/tenant-authorization";
import { searchBusinessKnowledge, type KnowledgeSource } from "@/lib/ai/services/retrieval-service";
import { recordAIUsage, recordAIUsageLimit, reserveCloudflareRequest } from "@/lib/ai/services/usage-service";
import { loadOrgProviderSettings } from "@/lib/ai/services/ai-provider-settings-service";
import type { OrgProviderSetting } from "@/lib/ai/providers/provider-chain";

export type AIUsageWrite = {
  source: AIUsageSource;
  provider: string;
  model: string | null;
  status: AIUsageStatus;
  errorCode?: string | null;
  responseTimeMs: number;
  promptTokens?: number;
  completionTokens?: number;
  reportedNeurons?: number;
  reservedDateKey?: string;
};

export type AIStorage = {
  searchKnowledge(query: string, limit: number): Promise<KnowledgeSource[]>;
  reserve(): Promise<Awaited<ReturnType<typeof reserveCloudflareRequest>>>;
  record(input: AIUsageWrite): Promise<void>;
  recordLimit(source: AIUsageSource, scope: "global" | "organization" | "provider"): Promise<void>;
  loadProviderSettings?: () => Promise<OrgProviderSetting[]>;
};

export type TenantTransactionRunner = <T>(operation: (tx: DatabaseTransaction, context: TenantBusinessScope) => Promise<T>) => Promise<T>;

/** The runner must open a fresh, verified tenant transaction for every storage call. */
export function createAIStorage(run: TenantTransactionRunner, expected: TenantBusinessScope): AIStorage {
  const scoped = <T>(operation: (tx: DatabaseTransaction, context: TenantBusinessScope) => Promise<T>) => run(async (tx, context) => {
    if (context.organizationId !== expected.organizationId || context.businessId !== expected.businessId) {
      throw new Error("Tenant context changed during AI operation.");
    }
    return operation(tx, context);
  });
  return {
    searchKnowledge: (query, limit) => scoped((tx, context) => searchBusinessKnowledge(tx, context, query, limit)),
    reserve: () => scoped((tx, context) => reserveCloudflareRequest(tx, context)),
    record: (input) => scoped(async (tx, context) => { await recordAIUsage(tx, context, input); }),
    recordLimit: (source, scope) => scoped(async (tx, context) => { await recordAIUsageLimit(tx, context, { source, scope }); }),
    loadProviderSettings: () => scoped((tx, context) => loadOrgProviderSettings(tx, context)),
  };
}

