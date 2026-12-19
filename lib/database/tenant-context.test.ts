import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const authMock = vi.hoisted(() => ({ getServerSession: vi.fn() }));
vi.mock("next-auth", () => ({ getServerSession: authMock.getServerSession }));

import { withTenantContext } from "@/lib/database/tenant-context";
import { addFixtureMember, cleanupOrganizations, seedUser, seedWorkspace, tenantTransaction } from "@/tests/rls-test-helpers";
import { prisma } from "@/lib/db";

const suffix = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
const userId = `tenant_ctx_user_${suffix}`;
const ownerA = `tenant_ctx_owner_a_${suffix}`;
const ownerB = `tenant_ctx_owner_b_${suffix}`;
const orgA = `tenant_ctx_org_a_${suffix}`;
const orgB = `tenant_ctx_org_b_${suffix}`;
const businessA = `tenant_ctx_business_a_${suffix}`;
const businessB = `tenant_ctx_business_b_${suffix}`;

describe("tenant transaction context", () => {
  beforeAll(async () => {
    await seedWorkspace({ userId: ownerA, email: `${ownerA}@example.test`, organizationId: orgA, businessId: businessA, name: "Tenant A" });
    await seedWorkspace({ userId: ownerB, email: `${ownerB}@example.test`, organizationId: orgB, businessId: businessB, name: "Tenant B" });
    await seedUser({ id: userId, email: `${userId}@example.test` });
    await addFixtureMember({ userId: ownerA, organizationId: orgA, businessId: businessA, role: "OWNER" }, userId, "AGENT");
    await addFixtureMember({ userId: ownerB, organizationId: orgB, businessId: businessB, role: "OWNER" }, userId, "AGENT");
    authMock.getServerSession.mockResolvedValue({ user: { id: userId, organizationId: orgA } });
  });

  afterAll(async () => {
    await cleanupOrganizations([orgA, orgB], [userId]);
  });

  it("sets identity and live membership tenant GUCs on the same transaction client", async () => {
    const result = await withTenantContext({}, async (tx, context) => {
      const settings = await tx.$queryRaw<Array<{ user_id: string; organization_id: string; business_id: string }>>`
        SELECT current_setting('app.user_id', true) AS user_id,
               current_setting('app.organization_id', true) AS organization_id,
               current_setting('app.business_id', true) AS business_id
      `;
      return { context, settings: settings[0] };
    });

    expect(result?.context).toEqual({ userId, organizationId: orgA, businessId: businessA, role: "AGENT" });
    expect(result?.settings).toEqual({ user_id: userId, organization_id: orgA, business_id: businessA });
  });

  it("rejects an organization without live membership, even if requested explicitly", async () => {
    const outsider = `tenant_ctx_outsider_${suffix}`;
    await seedUser({ id: outsider, email: `${outsider}@example.test` });
    authMock.getServerSession.mockResolvedValue({ user: { id: outsider, organizationId: orgA } });
    expect(await withTenantContext({ requestedOrganizationId: orgB }, async () => true)).toBeNull();
    await cleanupOrganizations([], [outsider]);
    authMock.getServerSession.mockResolvedValue({ user: { id: userId, organizationId: orgA } });
  });

  it("allows a requested workspace switch only to another live membership", async () => {
    const result = await withTenantContext({ requestedOrganizationId: orgB }, async (_tx, context) => context);
    expect(result).toEqual({ userId, organizationId: orgB, businessId: businessB, role: "AGENT" });
  });

  it("reflects role changes and removed memberships on each new transaction", async () => {
    await tenantTransaction({ userId: ownerA, organizationId: orgA, businessId: businessA, role: "OWNER" }, (tx) => tx.organizationMember.update({
      where: { organizationId_userId: { organizationId: orgA, userId } }, data: { role: "ADMIN" },
    }));
    expect((await withTenantContext({}, async (_tx, context) => context.role))?.toString()).toBe("ADMIN");
    await tenantTransaction({ userId: ownerA, organizationId: orgA, businessId: businessA, role: "OWNER" }, (tx) => tx.organizationMember.delete({ where: { organizationId_userId: { organizationId: orgA, userId } } }));
    expect(await withTenantContext({}, async () => true)).toBeNull();
  });

  it("clears transaction-local settings before a pooled connection is reused", async () => {
    await addFixtureMember({ userId: ownerA, organizationId: orgA, businessId: businessA, role: "OWNER" }, userId, "AGENT");
    for (let index = 0; index < 5; index += 1) {
      await withTenantContext({}, async () => undefined);
      const settings = await prisma.$queryRaw<Array<{ user_id: string; organization_id: string; business_id: string }>>`
        SELECT current_setting('app.user_id', true) AS user_id,
               current_setting('app.organization_id', true) AS organization_id,
               current_setting('app.business_id', true) AS business_id
      `;
      expect(settings[0]).toEqual({ user_id: "", organization_id: "", business_id: "" });
    }
  });

  it("returns no context without an authenticated session", async () => {
    authMock.getServerSession.mockResolvedValue(null);
    expect(await withTenantContext({}, async () => true)).toBeNull();
    authMock.getServerSession.mockResolvedValue({ user: { id: userId, organizationId: orgA } });
  });
});
