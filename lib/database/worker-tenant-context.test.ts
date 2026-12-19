import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withWorkerChannelContext, withWorkerOutboundContext } from "@/lib/database/worker-tenant-context";
import { claimOutboundBatch } from "@/lib/queue/worker-service";
import { JOB_LEASE_MS } from "@/lib/queue/retry-policy";
import { fixturePrisma } from "@/tests/rls-test-helpers";

const enabled = Boolean(process.env.RUNTIME_TEST_DATABASE_URL && process.env.WORKER_TEST_DATABASE_URL);
const getFixture = () => fixturePrisma();
const suffix = crypto.randomUUID();
const ids = { org: `worker-context-org-${suffix}`, otherOrg: `worker-context-other-org-${suffix}`, business: `worker-context-business-${suffix}`, channel: `worker-context-channel-${suffix}` };
let jobId = "";
let leaseAt = new Date();

describe.skipIf(!enabled)("restricted worker tenant context", () => {
  beforeAll(async () => {
    const fixture = getFixture();
    await fixture.organization.createMany({ data: [{ id: ids.org, name: "Worker context" }, { id: ids.otherOrg, name: "Forged org" }] });
    await fixture.business.create({ data: { id: ids.business, organizationId: ids.org, name: "Worker context business", category: "Test" } });
    await fixture.whatsAppChannel.create({ data: { id: ids.channel, businessId: ids.business, phoneNumberId: ids.channel, connectionStatus: "CONNECTED" } });
    const conversation = await fixture.conversation.create({ data: { businessId: ids.business, whatsappChannelId: ids.channel, customerPhone: "+15551112222" } });
    const message = await fixture.message.create({ data: { businessId: ids.business, conversationId: conversation.id, whatsappChannelId: ids.channel, direction: "OUTBOUND", role: "HUMAN", content: "Test" } });
    const job = await fixture.outboundMessageJob.create({ data: { organizationId: ids.org, businessId: ids.business, channelId: ids.channel, conversationId: conversation.id, messageId: message.id, idempotencyKey: `worker-context:${suffix}` } });
    jobId = job.id;
    leaseAt = new Date(Date.now() - JOB_LEASE_MS * 2);
    await fixture.outboundMessageJob.update({ where: { id: jobId }, data: { status: "PROCESSING", lockedAt: leaseAt, attempts: 1 } });
  });

  afterAll(async () => {
    await getFixture().organization.deleteMany({ where: { id: { in: [ids.org, ids.otherOrg] } } });
  });

  it("derives channel tenant context from persisted relationships with the worker role", async () => {
    const result = await withWorkerChannelContext(ids.channel, async (tx, context) => {
      const [state] = await tx.$queryRaw<Array<{ role: string; organizationId: string; businessId: string }>>`
        SELECT current_user AS role, current_setting('app.organization_id', true) AS "organizationId", current_setting('app.business_id', true) AS "businessId"
      `;
      return { context, state };
    });
    expect(result?.context).toMatchObject({ organizationId: ids.org, businessId: ids.business, channelId: ids.channel });
    expect(result?.state).toEqual({ role: "whatsapp_ai_worker", organizationId: ids.org, businessId: ids.business });
    await expect(withWorkerChannelContext(`unknown-${suffix}`, async () => true)).resolves.toBeNull();
  });

  it("validates exact job leases and persisted organization ownership", async () => {
    const correct = await withWorkerOutboundContext({ jobId, lockedAt: leaseAt }, async (_tx, context) => context);
    expect(correct).toMatchObject({ organizationId: ids.org, businessId: ids.business, leaseId: jobId, leaseAt });
    await expect(withWorkerOutboundContext({ jobId, lockedAt: new Date() }, async () => true)).resolves.toBeNull();
    await getFixture().outboundMessageJob.update({ where: { id: jobId }, data: { organizationId: ids.otherOrg } });
    await expect(withWorkerOutboundContext({ jobId, lockedAt: leaseAt }, async () => true)).resolves.toBeNull();
    await getFixture().outboundMessageJob.update({ where: { id: jobId }, data: { organizationId: ids.org } });
  });

  it("reclaims an expired pre-send lease atomically", async () => {
    const [claim] = await claimOutboundBatch(1, jobId);
    expect(claim?.id).toBe(jobId);
    expect(claim?.lockedAt).toBeInstanceOf(Date);
    const row = await getFixture().outboundMessageJob.findUniqueOrThrow({ where: { id: jobId } });
    expect(row).toMatchObject({ status: "PROCESSING", attempts: 2, sendStartedAt: null });
    expect(row.lockedAt!.getTime()).toBeGreaterThan(leaseAt.getTime());
  });
});
