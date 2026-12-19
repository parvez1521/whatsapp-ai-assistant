import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantBusinessScope } from "@/lib/database/tenant-authorization";
import { env } from "@/lib/env";
import { AIUsageLimitError } from "@/lib/ai/errors/ai-errors";
import type { AIUsageSource, AIUsageStatus } from "@/generated/prisma/client";

export function aiUsageDateKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function isAIUsageAdmin(userId: string) {
  return env.CLOUDFLARE_AI_USAGE_ADMIN_USER_IDS.split(",").map((id) => id.trim()).filter(Boolean).includes(userId);
}

export async function reserveCloudflareRequest(tx: DatabaseTransaction, context: TenantBusinessScope) {
  const dateKey = aiUsageDateKey();
  const organizationScope = `org:${context.organizationId}`;
  const globalScope = "global";
  await tx.aIUsageCounter.createMany({
      data: [
        { dateKey, scopeKey: globalScope },
        { dateKey, scopeKey: organizationScope },
      ],
      skipDuplicates: true,
    });
    const global = await tx.aIUsageCounter.findUniqueOrThrow({ where: { dateKey_scopeKey: { dateKey, scopeKey: globalScope } } });
    if (global.providerQuotaExhausted) throw new AIUsageLimitError("provider");
    const globalReservation = await tx.aIUsageCounter.updateMany({
      where: { dateKey, scopeKey: globalScope, requestCount: { lt: env.CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP } },
      data: { requestCount: { increment: 1 } },
    });
    if (!globalReservation.count) throw new AIUsageLimitError("global");
    const organizationReservation = await tx.aIUsageCounter.updateMany({
      where: { dateKey, scopeKey: organizationScope, requestCount: { lt: env.CLOUDFLARE_AI_ORG_DAILY_REQUEST_CAP } },
      data: { requestCount: { increment: 1 } },
    });
    if (!organizationReservation.count) throw new AIUsageLimitError("organization");
  return { dateKey, globalScope, organizationScope };
}

export async function recordAIUsage(tx: DatabaseTransaction, context: TenantBusinessScope, input: {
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
}) {
  const dateKey = input.reservedDateKey;
    if (dateKey) {
      const success = input.status === "SUCCESS";
      const data = {
        ...(success ? { successCount: { increment: 1 } } : { failureCount: { increment: 1 } }),
        responseTimeMsTotal: { increment: BigInt(input.responseTimeMs) },
        ...(input.promptTokens !== undefined ? { promptTokensTotal: { increment: BigInt(input.promptTokens) } } : {}),
        ...(input.completionTokens !== undefined ? { completionTokensTotal: { increment: BigInt(input.completionTokens) } } : {}),
        ...(input.errorCode === "cloudflare_daily_quota" ? { providerQuotaExhausted: true } : {}),
      };
      await tx.aIUsageCounter.updateMany({ where: { dateKey, scopeKey: "global" }, data });
      await tx.aIUsageCounter.updateMany({ where: { dateKey, scopeKey: `org:${context.organizationId}` }, data });
    }
  await tx.aIUsageRecord.create({
      data: {
        organizationId: context.organizationId,
        businessId: context.businessId,
        source: input.source,
        provider: input.provider,
        model: input.model,
        status: input.status,
        errorCode: input.errorCode ?? null,
        responseTimeMs: Math.max(0, Math.round(input.responseTimeMs)),
        promptTokens: input.promptTokens ?? null,
        completionTokens: input.completionTokens ?? null,
        reportedNeurons: input.reportedNeurons ?? null,
      },
  });
}

export async function recordAIUsageLimit(tx: DatabaseTransaction, context: TenantBusinessScope, input: {
  source: AIUsageSource;
  scope: "global" | "organization" | "provider";
}) {
  await tx.aIUsageRecord.create({
    data: {
      organizationId: context.organizationId,
      businessId: context.businessId,
      source: input.source,
      provider: "cloudflare-workers-ai",
      model: env.CLOUDFLARE_AI_TEXT_MODEL,
      status: "LIMIT_REACHED",
      errorCode: `${input.scope}_limit_reached`,
    },
  });
}

export async function getAIUsageSummary(
  tx: DatabaseTransaction,
  context: TenantBusinessScope,
  { includeAllOrganizations = false }: { includeAllOrganizations?: boolean } = {},
) {
  const { organizationId, businessId } = context;
  const start = new Date(`${aiUsageDateKey()}T00:00:00.000Z`);
  const where = { createdAt: { gte: start }, ...(includeAllOrganizations ? {} : { organizationId }) };
  const [records, counters] = await Promise.all([
    tx.aIUsageRecord.findMany({ where, select: { status: true, responseTimeMs: true, provider: true, createdAt: true, organization: { select: { id: true, name: true } } } }),
    tx.aIUsageCounter.findMany({ where: { dateKey: aiUsageDateKey(), scopeKey: { in: ["global", `org:${organizationId}`] } } }),
  ]);
  const global = counters.find((item) => item.scopeKey === "global");
  const org = counters.find((item) => item.scopeKey === `org:${organizationId}`);
  const successful = records.filter((item) => item.status === "SUCCESS").length;
  const failed = records.filter((item) => item.status === "ERROR").length;
  const limitReached = records.filter((item) => item.status === "LIMIT_REACHED").length;
  const averageResponseTimeMs = successful ? Math.round(records.filter((item) => item.status === "SUCCESS").reduce((sum, item) => sum + item.responseTimeMs, 0) / successful) : 0;
  const orgName = records.find((item) => item.organization.id === organizationId)?.organization.name ?? "Current organization";
  const byOrganization = includeAllOrganizations ? [...records.reduce((map, item) => {
    const existing = map.get(item.organization.id) ?? { organizationId: item.organization.id, organizationName: item.organization.name, generations: 0, responseTimeMsTotal: 0 };
    existing.generations += 1;
    existing.responseTimeMsTotal += item.responseTimeMs;
    map.set(item.organization.id, existing);
    return map;
  }, new Map<string, { organizationId: string; organizationName: string; generations: number; responseTimeMsTotal: number }>()).values()] : [];
  return {
    dateKey: aiUsageDateKey(),
    global: { requests: global?.requestCount ?? 0, cap: env.CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP, quotaExhausted: global?.providerQuotaExhausted ?? false },
    organization: { id: organizationId, name: orgName, requests: org?.requestCount ?? 0, cap: env.CLOUDFLARE_AI_ORG_DAILY_REQUEST_CAP },
    generated: records.length,
    successful,
    failed,
    limitReached,
    averageResponseTimeMs,
    byOrganization,
    usageWarning: "Request counts are not Cloudflare Neurons. Actual neuron totals are shown only when a provider response reports them.",
    businessId,
  };
}
