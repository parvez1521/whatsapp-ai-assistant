import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { env } from "@/lib/env";
import { aiUsageDateKey, reserveCloudflareRequest } from "@/lib/ai/services/usage-service";
import { fixturePrisma, tenantTransaction } from "@/tests/rls-test-helpers";

describe("AI usage caps", () => {
  const scopes: Array<{ dateKey: string; scopeKey: string }> = [];
  afterAll(async () => { if (scopes.length) await fixturePrisma().aIUsageCounter.deleteMany({ where: { OR: scopes } }); });

  it("uses UTC daily keys and blocks global and organization caps atomically", async () => {
    expect(aiUsageDateKey(new Date("2026-12-14T01:00:00-08:00"))).toBe("2026-12-14");
    const dateKey = aiUsageDateKey();
    const orgId = `usage-test-${randomUUID()}`;
    const orgScope = `org:${orgId}`;
    const context = { userId: `user-${orgId}`, organizationId: orgId, businessId: `business-${orgId}`, role: "OWNER" as const };
    const oldGlobal = env.CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP;
    const oldOrg = env.CLOUDFLARE_AI_ORG_DAILY_REQUEST_CAP;
    const globalBefore = await tenantTransaction(context, (tx) => tx.aIUsageCounter.findUnique({ where: { dateKey_scopeKey: { dateKey, scopeKey: "global" } } }));
    env.CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP = 0;
    env.CLOUDFLARE_AI_ORG_DAILY_REQUEST_CAP = 1;
    scopes.push({ dateKey, scopeKey: orgScope });
    try {
      await expect(tenantTransaction(context, (tx) => reserveCloudflareRequest(tx, context))).rejects.toMatchObject({ scope: "global" });
      env.CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP = 1_000_000;
      await tenantTransaction(context, (tx) => tx.aIUsageCounter.create({ data: { dateKey, scopeKey: orgScope, requestCount: 1 } }));
      await expect(tenantTransaction(context, (tx) => reserveCloudflareRequest(tx, context))).rejects.toMatchObject({ scope: "organization" });
      expect(await tenantTransaction(context, (tx) => tx.aIUsageCounter.findUnique({ where: { dateKey_scopeKey: { dateKey, scopeKey: "global" } } }))).toEqual(globalBefore);
    } finally {
      env.CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP = oldGlobal;
      env.CLOUDFLARE_AI_ORG_DAILY_REQUEST_CAP = oldOrg;
    }
  });
});
