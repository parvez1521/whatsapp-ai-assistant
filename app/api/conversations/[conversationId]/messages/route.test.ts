import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));

import { getServerSession } from "next-auth";
import { POST } from "@/app/api/conversations/[conversationId]/messages/route";
import { cleanupOrganizations, fixturePrisma } from "@/tests/rls-test-helpers";

const mockedSession = vi.mocked(getServerSession);
const prisma = fixturePrisma();
const suffix = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
const ids = {
  orgA: `reply_org_a_${suffix}`,
  orgB: `reply_org_b_${suffix}`,
  agentA: `reply_agent_a_${suffix}`,
  ownerB: `reply_owner_b_${suffix}`,
  businessA: `reply_biz_a_${suffix}`,
  businessB: `reply_biz_b_${suffix}`,
  channelA: `reply_channel_a_${suffix}`,
  channelB: `reply_channel_b_${suffix}`,
};
let assignedConversationId = "";
let unassignedConversationId = "";
let otherTenantConversationId = "";

function session(userId: string, organizationId: string, role: "AGENT" | "OWNER") {
  mockedSession.mockResolvedValue({
    user: { id: userId, organizationId, businessId: "forged-business", role, email: `user-${suffix}@example.test` },
    expires: new Date(Date.now() + 60_000).toISOString(),
  } as never);
}

function post(conversationId: string, clientRequestId: string) {
  return POST(new Request(`http://localhost/api/conversations/${conversationId}/messages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ clientRequestId, content: "Thanks, our team can help." }),
  }), { params: Promise.resolve({ conversationId }) });
}

describe("manual WhatsApp replies", () => {
  beforeAll(async () => {
    await prisma.user.createMany({
      data: [
        { id: ids.agentA, email: `agent-${suffix}@example.test`, passwordHash: "test" },
        { id: ids.ownerB, email: `owner-${suffix}@example.test`, passwordHash: "test" },
      ],
    });
    await prisma.organization.createMany({ data: [{ id: ids.orgA, name: "Reply A" }, { id: ids.orgB, name: "Reply B" }] });
    await prisma.organizationMember.createMany({
      data: [
        { organizationId: ids.orgA, userId: ids.agentA, role: "AGENT" },
        { organizationId: ids.orgB, userId: ids.ownerB, role: "OWNER" },
      ],
    });
    await prisma.business.createMany({
      data: [
        { id: ids.businessA, organizationId: ids.orgA, name: "Reply Business A", category: "Retail" },
        { id: ids.businessB, organizationId: ids.orgB, name: "Reply Business B", category: "Retail" },
      ],
    });
    await prisma.whatsAppChannel.createMany({
      data: [
        { id: ids.channelA, businessId: ids.businessA, phoneNumberId: `811${Date.now()}`, connectionStatus: "CONNECTED" },
        { id: ids.channelB, businessId: ids.businessB, phoneNumberId: `822${Date.now()}`, connectionStatus: "CONNECTED" },
      ],
    });
    const assigned = await prisma.conversation.create({
      data: { businessId: ids.businessA, whatsappChannelId: ids.channelA, customerPhone: "15550008001", assignedToUserId: ids.agentA },
    });
    assignedConversationId = assigned.id;
    await prisma.message.create({
      data: { businessId: ids.businessA, conversationId: assigned.id, whatsappChannelId: ids.channelA, direction: "INBOUND", role: "CUSTOMER", content: "Can you help?", deliveryStatus: "RECEIVED" },
    });
    unassignedConversationId = (await prisma.conversation.create({
      data: { businessId: ids.businessA, whatsappChannelId: ids.channelA, customerPhone: "15550008002" },
    })).id;
    otherTenantConversationId = (await prisma.conversation.create({
      data: { businessId: ids.businessB, whatsappChannelId: ids.channelB, customerPhone: "15550008003" },
    })).id;
  });

  afterAll(async () => {
    await cleanupOrganizations([ids.orgA, ids.orgB], [ids.agentA, ids.ownerB]);
  });

  it("atomically queues the correct channel and safely reuses a duplicate request ID", async () => {
    session(ids.agentA, ids.orgA, "AGENT");
    const clientRequestId = crypto.randomUUID();
    const first = await post(assignedConversationId, clientRequestId);
    expect(first.status).toBe(200);
    expect(await first.json()).toMatchObject({ message: { deliveryStatus: "PENDING", channelMessageId: null } });
    expect(await prisma.outboundMessageJob.count({ where: { message: { clientRequestId } } })).toBe(1);
    expect(await prisma.message.findFirstOrThrow({ where: { clientRequestId } })).toMatchObject({ role: "HUMAN" });
    expect(await prisma.outboundMessageJob.findFirstOrThrow({ where: { message: { clientRequestId } }, select: { channelId: true, businessId: true, organizationId: true } })).toEqual({ channelId: ids.channelA, businessId: ids.businessA, organizationId: ids.orgA });
    expect((await prisma.conversation.findUniqueOrThrow({ where: { id: assignedConversationId } })).autoReplyPaused).toBe(true);
    const duplicate = await post(assignedConversationId, clientRequestId);
    expect(duplicate.status).toBe(200);
    expect(await duplicate.json()).toMatchObject({ duplicateRequest: true });
  });

  it("prevents Agents from replying outside their assigned conversation or tenant", async () => {
    session(ids.agentA, ids.orgA, "AGENT");
    expect((await post(unassignedConversationId, crypto.randomUUID())).status).toBe(404);
    expect((await post(otherTenantConversationId, crypto.randomUUID())).status).toBe(404);
  });

  it("rejects unauthenticated replies", async () => {
    mockedSession.mockResolvedValue(null);
    expect((await post(assignedConversationId, crypto.randomUUID())).status).toBe(401);
  });
});
