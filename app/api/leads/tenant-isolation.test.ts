import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ getServerSession: vi.fn() }));

import { getServerSession } from "next-auth";
import { PATCH } from "@/app/api/leads/[leadId]/route";
import { PATCH as patchConversation } from "@/app/api/conversations/[conversationId]/route";
import { cleanupOrganizations, fixturePrisma, seedUser, seedWorkspace, tenantTransaction } from "@/tests/rls-test-helpers";

const prisma = fixturePrisma();

const mockedGetServerSession = vi.mocked(getServerSession);
const suffix = `${Date.now()}_${Math.random().toString(36).slice(2)}`;

describe("lead API tenant authorization", () => {
  const ids = {
    orgA: `org_api_a_${suffix}`,
    orgB: `org_api_b_${suffix}`,
    ownerA: `usr_api_a_${suffix}`,
    agentA: `usr_api_agent_${suffix}`,
    ownerB: `usr_api_b_${suffix}`,
    businessA: `biz_api_a_${suffix}`,
    businessB: `biz_api_b_${suffix}`,
  };
  let leadB = "";
  let assignedConversation = "";
  let unassignedConversation = "";

  beforeAll(async () => {
    await seedWorkspace({ userId: ids.ownerA, email: `api-a-${suffix}@example.test`, organizationId: ids.orgA, businessId: ids.businessA, name: "API A" });
    await seedWorkspace({ userId: ids.ownerB, email: `api-b-${suffix}@example.test`, organizationId: ids.orgB, businessId: ids.businessB, name: "API B" });
    await seedUser({ id: ids.agentA, email: `api-agent-${suffix}@example.test` });
    await tenantTransaction({ userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" }, (tx) => tx.organizationMember.create({ data: { organizationId: ids.orgA, userId: ids.agentA, role: "AGENT" } }));
    leadB = (
      await prisma.lead.create({
        data: { businessId: ids.businessB, phone: "+15550001001", status: "NEW" },
        select: { id: true },
      })
    ).id;
    assignedConversation = (
      await prisma.conversation.create({
        data: { businessId: ids.businessA, customerPhone: `+1555${suffix.slice(-7)}`, assignedToUserId: ids.agentA },
        select: { id: true },
      })
    ).id;
    unassignedConversation = (
      await prisma.conversation.create({
        data: { businessId: ids.businessA, customerPhone: `+1666${suffix.slice(-7)}` },
        select: { id: true },
      })
    ).id;
  });

  afterAll(async () => {
    await cleanupOrganizations([ids.orgA, ids.orgB], [ids.agentA]);
  });

  it("ignores a forged organization/business ID and cannot update another tenant's lead", async () => {
    mockedGetServerSession.mockResolvedValue({
      user: {
        id: ids.ownerA,
        organizationId: ids.orgA,
        businessId: ids.businessB,
        role: "OWNER",
        email: `api-a-${suffix}@example.test`,
      },
      expires: new Date(Date.now() + 60_000).toISOString(),
    } as never);

    const request = new Request(`http://localhost/api/leads/${leadB}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "CONTACTED", organizationId: ids.orgB, businessId: ids.businessB }),
    });
    const response = await PATCH(request, { params: Promise.resolve({ leadId: leadB }) });

    expect(response.status).toBe(404);
    expect((await prisma.lead.findUniqueOrThrow({ where: { id: leadB } })).status).toBe("NEW");
  });

  it("rejects unauthenticated writes", async () => {
    mockedGetServerSession.mockResolvedValue(null);
    const response = await PATCH(
      new Request("http://localhost/api/leads/unknown", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "CONTACTED" }),
      }),
      { params: Promise.resolve({ leadId: "unknown" }) },
    );
    expect(response.status).toBe(401);
  });

  it("lets an Agent update assigned conversations only", async () => {
    mockedGetServerSession.mockResolvedValue({
      user: {
        id: ids.agentA,
        organizationId: ids.orgA,
        businessId: ids.businessB,
        role: "OWNER",
        email: `api-agent-${suffix}@example.test`,
      },
      expires: new Date(Date.now() + 60_000).toISOString(),
    } as never);

    const assigned = await patchConversation(
      new Request("http://localhost/api/conversations/assigned", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "CLOSED", organizationId: ids.orgB }),
      }),
      { params: Promise.resolve({ conversationId: assignedConversation }) },
    );
    expect(assigned.status).toBe(200);

    const unassigned = await patchConversation(
      new Request("http://localhost/api/conversations/unassigned", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "CLOSED" }),
      }),
      { params: Promise.resolve({ conversationId: unassignedConversation }) },
    );
    expect(unassigned.status).toBe(404);
  });
});
