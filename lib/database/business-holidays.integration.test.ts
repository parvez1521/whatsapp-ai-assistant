import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { addFixtureMember, cleanupOrganizations, seedUser, seedWorkspace, tenantTransaction, workerTransaction, type RlsFixtureContext } from "@/tests/rls-test-helpers";

const enabled = Boolean(process.env.RUNTIME_TEST_DATABASE_URL && process.env.WORKER_TEST_DATABASE_URL);
const suffix = randomUUID();
const orgIds = [`holiday_org_a_${suffix}`, `holiday_org_b_${suffix}`];
const contexts: RlsFixtureContext[] = [];

describe.skipIf(!enabled)("tenant business holidays", () => {
  beforeAll(async () => {
    for (const [index, organizationId] of orgIds.entries()) {
      const seeded = await seedWorkspace({ userId: `holiday_user_${index}_${suffix}`, email: `holiday_${index}_${suffix}@example.test`, organizationId, businessId: `holiday_business_${index}_${suffix}`, name: "Holiday test" });
      if (!seeded) throw new Error("Could not create holiday test workspace.");
      contexts.push({ userId: seeded.user.id, organizationId, businessId: seeded.business.id, role: "OWNER" });
    }
  });
  afterAll(async () => cleanupOrganizations(orgIds));

  it("enforces tenant scope, owner/admin writes and worker-only reads", async () => {
    const owner = contexts[0]; const other = contexts[1];
    const holiday = await tenantTransaction(owner, (tx) => tx.businessHoliday.create({ data: {
      organizationId: owner.organizationId, businessId: owner.businessId, date: new Date("2026-12-25T00:00:00.000Z"),
      name: "Christmas", isClosedAllDay: true, recursAnnually: true,
    } }));
    expect(await tenantTransaction(other, (tx) => tx.businessHoliday.findMany({ where: { id: holiday.id } }))).toHaveLength(0);
    const workerRead = await workerTransaction({ ...owner, channelId: "unused-test-channel" }, (tx) => tx.businessHoliday.findMany({ where: { businessId: owner.businessId } }));
    expect(workerRead.map((item) => item.id)).toContain(holiday.id);

    const agent = { ...owner, role: "AGENT" as const };
    const agentUserId = `holiday_agent_${suffix}`;
    await seedUser({ id: agentUserId, email: `${agentUserId}@example.test` });
    await addFixtureMember(owner, agentUserId, "AGENT");
    await expect(tenantTransaction({ ...agent, userId: agentUserId }, (tx) => tx.businessHoliday.create({ data: {
      organizationId: owner.organizationId, businessId: owner.businessId, date: new Date("2026-12-26T00:00:00.000Z"), name: "Boxing Day", isClosedAllDay: true,
    } }))).rejects.toBeDefined();
  });
});
