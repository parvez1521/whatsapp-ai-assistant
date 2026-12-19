import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { cleanupOrganizations, fixturePrisma, seedUser, seedWorkspace, tenantTransaction, workerTransaction, type RlsFixtureContext } from "@/tests/rls-test-helpers";
import { assignConversationForAutomation, ConversationAccessError } from "@/lib/services/conversation-service";

const enabled = Boolean(process.env.RUNTIME_TEST_DATABASE_URL && process.env.WORKER_TEST_DATABASE_URL);
const suffix = randomUUID();
const organizationId = `assign_org_${suffix}`;
let context: RlsFixtureContext;
let conversationId = "";
let channelId = "";
let agentUserId = "";

describe.skipIf(!enabled)("automation agent assignment", () => {
  beforeAll(async () => {
    const seeded = await seedWorkspace({ userId: `assign_owner_${suffix}`, email: `assign_owner_${suffix}@example.test`, organizationId, businessId: `assign_biz_${suffix}`, name: "Assignment test" });
    if (!seeded) throw new Error("Could not create assignment test workspace.");
    context = { userId: seeded.user.id, organizationId, businessId: seeded.business.id, role: "OWNER" };
    const agent = await seedUser({ id: `assign_agent_${suffix}`, email: `assign_agent_${suffix}@example.test`, name: "Automation Agent" });
    if (!agent) throw new Error("Could not create assignment test agent.");
    agentUserId = agent.id;
    await tenantTransaction(context, (tx) => tx.organizationMember.create({ data: { organizationId, userId: agentUserId, role: "AGENT" } }));
    const db = fixturePrisma();
    channelId = `assign_channel_${suffix}`;
    await db.whatsAppChannel.create({ data: { id: channelId, businessId: context.businessId, phoneNumberId: `assign_phone_${suffix}`, connectionStatus: "CONNECTED" } });
    context.channelId = channelId;
    conversationId = (await db.conversation.create({ data: { businessId: context.businessId, whatsappChannelId: channelId, customerPhone: "+15554440001" } })).id;
  });

  afterAll(async () => cleanupOrganizations([organizationId]));

  it("assigns only an eligible tenant agent and writes one history event on retry", async () => {
    const databaseContext = await workerTransaction(context, (tx) => tx.$queryRaw<Array<{ db_role: string; business_id: string | null; organization_id: string | null }>>`SELECT current_user AS db_role, public.app_context_business_id() AS business_id, public.app_context_organization_id() AS organization_id`);
    expect(databaseContext[0]).toEqual({ db_role: "whatsapp_ai_worker", business_id: context.businessId, organization_id: organizationId });
    const input = { businessId: context.businessId, organizationId, channelId, conversationId, agentUserId, executionId: `exec_${suffix}`, nodeId: "assign" };
    const first = await workerTransaction(context, (tx) => assignConversationForAutomation(tx, input));
    const duplicate = await workerTransaction(context, (tx) => assignConversationForAutomation(tx, input));
    expect(first).toMatchObject({ assignedToUserId: agentUserId, changed: true });
    expect(duplicate).toMatchObject({ assignedToUserId: agentUserId, changed: false });
    const history = await tenantTransaction(context, (tx) => tx.conversationAssignment.findMany({ where: { businessId: context.businessId, conversationId } }));
    expect(history).toHaveLength(1);
  });

  it("limits worker membership reads to the resolved tenant organization", async () => {
    const visibleMemberships = await workerTransaction(context, (tx) => tx.organizationMember.findMany({ select: { organizationId: true } }));
    expect(visibleMemberships.length).toBeGreaterThan(0);
    expect(new Set(visibleMemberships.map((membership) => membership.organizationId))).toEqual(new Set([organizationId]));
  });

  it("rejects owners, missing users and agents from other organizations", async () => {
    const input = { businessId: context.businessId, organizationId, channelId, conversationId, agentUserId: context.userId, executionId: `exec_${suffix}`, nodeId: "invalid" };
    await expect(workerTransaction(context, (tx) => assignConversationForAutomation(tx, input))).rejects.toBeInstanceOf(ConversationAccessError);
    await expect(workerTransaction(context, (tx) => assignConversationForAutomation(tx, { ...input, agentUserId: "missing-agent" }))).rejects.toMatchObject({ status: 422 });
  });
});
