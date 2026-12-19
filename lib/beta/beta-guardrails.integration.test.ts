import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  BetaInviteError,
  createBetaInvite,
  revokeBetaInvite,
  validateAndRedeemBetaInvite,
} from "@/lib/beta/invite-service";
import { consumeTenantUsageQuota } from "@/lib/beta/usage-guardrails";
import {
  cleanupOrganizations,
  fixturePrisma,
  seedWorkspace,
  tenantTransaction,
  workerTransaction,
  type RlsFixtureContext,
} from "@/tests/rls-test-helpers";

const suffix = randomUUID().slice(0, 8);
const orgA = `org_beta_a_${suffix}`;
const orgB = `org_beta_b_${suffix}`;
const bizA = `biz_beta_a_${suffix}`;
const bizB = `biz_beta_b_${suffix}`;
const userA = `user_beta_a_${suffix}`;
const userB = `user_beta_b_${suffix}`;

const ctxA: RlsFixtureContext = { userId: userA, organizationId: orgA, businessId: bizA, role: "OWNER" };
const ctxB: RlsFixtureContext = { userId: userB, organizationId: orgB, businessId: bizB, role: "OWNER" };

describe("beta invite lifecycle & per-tenant usage guardrails", () => {
  const createdInviteCodes: string[] = [];
  let channelAId = "";

  beforeAll(async () => {
    await seedWorkspace({ userId: userA, email: `${userA}@example.test`, organizationId: orgA, businessId: bizA, name: `Beta A ${suffix}` });
    await seedWorkspace({ userId: userB, email: `${userB}@example.test`, organizationId: orgB, businessId: bizB, name: `Beta B ${suffix}` });
    await tenantTransaction(ctxA, async (tx) => {
      const ch = await tx.whatsAppChannel.create({
        data: { businessId: bizA, phoneNumberId: `pn_beta_${suffix}`, connectionStatus: "CONNECTED" },
      });
      channelAId = ch.id;
    });
  });

  afterAll(async () => {
    await fixturePrisma().betaInviteCode.deleteMany({ where: { code: { in: createdInviteCodes } } }).catch(() => {});
    await cleanupOrganizations([orgA, orgB], [userA, userB]);
  });

  it("enforces single/multi-use, expiry, and revocation on beta invite codes", async () => {
    const db = fixturePrisma();
    const single = await createBetaInvite(db, { code: `SINGLE-${suffix}`, maxUses: 1 });
    const multi = await createBetaInvite(db, { code: `MULTI-${suffix}`, maxUses: 2 });
    const expired = await createBetaInvite(db, { code: `EXP-${suffix}`, maxUses: 1, expiresAt: new Date("2020-01-01T00:00:00Z") });
    const revoked = await createBetaInvite(db, { code: `REV-${suffix}`, maxUses: 5 });
    createdInviteCodes.push(single.code, multi.code, expired.code, revoked.code);

    // Single-use succeeds once, then rejects
    await tenantTransaction(ctxA, (tx) => validateAndRedeemBetaInvite(tx, { code: single.code }));
    await expect(
      tenantTransaction(ctxA, (tx) => validateAndRedeemBetaInvite(tx, { code: single.code })),
    ).rejects.toBeInstanceOf(BetaInviteError);

    // Multi-use succeeds twice, then rejects
    await tenantTransaction(ctxA, (tx) => validateAndRedeemBetaInvite(tx, { code: multi.code }));
    await tenantTransaction(ctxA, (tx) => validateAndRedeemBetaInvite(tx, { code: multi.code }));
    await expect(
      tenantTransaction(ctxA, (tx) => validateAndRedeemBetaInvite(tx, { code: multi.code })),
    ).rejects.toBeInstanceOf(BetaInviteError);

    // Expired rejects
    await expect(
      tenantTransaction(ctxA, (tx) => validateAndRedeemBetaInvite(tx, { code: expired.code })),
    ).rejects.toBeInstanceOf(BetaInviteError);

    // Revoked rejects
    await revokeBetaInvite(db, revoked.code);
    await expect(
      tenantTransaction(ctxA, (tx) => validateAndRedeemBetaInvite(tx, { code: revoked.code })),
    ).rejects.toBeInstanceOf(BetaInviteError);
  });

  it("enforces per-tenant usage limits with pause + in-app notice and RLS isolation", async () => {
    const now = new Date("2026-12-18T12:00:00Z");

    const r1 = await workerTransaction({ ...ctxA, channelId: channelAId }, (tx) =>
      consumeTenantUsageQuota(tx, ctxA, { metric: "ai_replies", limitOverride: 2, now }),
    );
    expect(r1).toMatchObject({ allowed: true, used: 1, limit: 2 });

    const r2 = await workerTransaction({ ...ctxA, channelId: channelAId }, (tx) =>
      consumeTenantUsageQuota(tx, ctxA, { metric: "ai_replies", limitOverride: 2, now }),
    );
    expect(r2).toMatchObject({ allowed: true, used: 2, limit: 2 });

    // Over limit -> paused_and_notified + in-app BusinessNotification created
    const r3 = await workerTransaction({ ...ctxA, channelId: channelAId }, (tx) =>
      consumeTenantUsageQuota(tx, ctxA, { metric: "ai_replies", limitOverride: 2, now }),
    );
    expect(r3).toMatchObject({ allowed: false, used: 2, limit: 2, action: "paused_and_notified" });

    const notices = await tenantTransaction(ctxA, (tx) =>
      tx.businessNotification.findMany({ where: { businessId: bizA, title: "Monthly usage limit reached" } }),
    );
    expect(notices.length).toBeGreaterThanOrEqual(1);

    // Tenant B cannot see or mutate Tenant A's usage counter
    const bRows = await tenantTransaction(ctxB, (tx) =>
      tx.tenantUsageCounter.findMany({ where: { businessId: bizA } }),
    );
    expect(bRows).toHaveLength(0);

    await expect(
      tenantTransaction(ctxB, (tx) =>
        tx.tenantUsageCounter.create({
          data: { organizationId: orgA, businessId: bizA, periodKey: "2026-12" },
        }),
      ),
    ).rejects.toBeDefined();
  });
});
