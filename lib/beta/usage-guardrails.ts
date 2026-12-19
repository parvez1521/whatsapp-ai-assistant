import type { DatabaseTransaction } from "@/lib/database/client";
import { env } from "@/lib/env";
import { createDomainEventNotifications } from "@/lib/services/notification-service";

export type TenantUsageMetric = "messages" | "ai_replies" | "automations";

export const PLACEHOLDER_TENANT_LIMITS: Record<TenantUsageMetric, number> = {
  messages: env.TENANT_MONTHLY_MESSAGE_LIMIT,
  ai_replies: env.TENANT_MONTHLY_AI_REPLY_LIMIT,
  automations: env.TENANT_MONTHLY_AUTOMATION_LIMIT,
};

export function currentUsagePeriodKey(now = new Date()): string {
  return now.toISOString().slice(0, 7); // YYYY-MM (UTC)
}

export type QuotaCheckResult =
  | {
      allowed: true;
      metric: TenantUsageMetric;
      periodKey: string;
      used: number;
      limit: number;
    }
  | {
      allowed: false;
      metric: TenantUsageMetric;
      periodKey: string;
      used: number;
      limit: number;
      action: "paused_and_notified";
    };

export async function consumeTenantUsageQuota(
  tx: DatabaseTransaction,
  context: { organizationId: string; businessId: string },
  input: {
    metric: TenantUsageMetric;
    limitOverride?: number;
    now?: Date;
  },
): Promise<QuotaCheckResult> {
  const now = input.now ?? new Date();
  const periodKey = currentUsagePeriodKey(now);
  const limit = input.limitOverride ?? PLACEHOLDER_TENANT_LIMITS[input.metric];

  const row = await tx.tenantUsageCounter.upsert({
    where: {
      businessId_periodKey: {
        businessId: context.businessId,
        periodKey,
      },
    },
    create: {
      organizationId: context.organizationId,
      businessId: context.businessId,
      periodKey,
    },
    update: {},
  });

  const currentUsed =
    input.metric === "messages"
      ? row.messagesCount
      : input.metric === "ai_replies"
        ? row.aiRepliesCount
        : row.automationsCount;

  if (currentUsed >= limit) {
    if (!row.limitNotifiedAt) {
      await tx.tenantUsageCounter.update({
        where: { id: row.id },
        data: { limitNotifiedAt: now },
      });
    }
    await createDomainEventNotifications(tx, {
      organizationId: context.organizationId,
      businessId: context.businessId,
      eventKey: `usage-limit:${input.metric}:${periodKey}`,
      type: "WORKFLOW_FAILED",
      title: "Monthly usage limit reached",
      body: `Monthly ${input.metric.replaceAll("_", " ")} limit (${limit}) reached for ${periodKey}. Processing is paused until the next period or limit increase.`,
      href: "/settings/ai-usage",
    });
    return {
      allowed: false,
      metric: input.metric,
      periodKey,
      used: currentUsed,
      limit,
      action: "paused_and_notified",
    };
  }

  const updated = await tx.tenantUsageCounter.update({
    where: { id: row.id },
    data:
      input.metric === "messages"
        ? { messagesCount: { increment: 1 } }
        : input.metric === "ai_replies"
          ? { aiRepliesCount: { increment: 1 } }
          : { automationsCount: { increment: 1 } },
  });

  const nextUsed =
    input.metric === "messages"
      ? updated.messagesCount
      : input.metric === "ai_replies"
        ? updated.aiRepliesCount
        : updated.automationsCount;

  return {
    allowed: true,
    metric: input.metric,
    periodKey,
    used: nextUsed,
    limit,
  };
}
