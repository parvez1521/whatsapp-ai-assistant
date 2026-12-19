import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { cleanupOrganizations, fixturePrisma, seedUser, seedWorkspace, tenantTransaction } from "@/tests/rls-test-helpers";

const prisma = fixturePrisma();
import { listConversations, listLeads } from "@/lib/services/dashboard-service";
import { addOrganizationMember, listOrganizationMembers, removeOrganizationMember, updateOrganizationMember } from "@/lib/services/organization-service";
import { updateLeadStatus } from "@/lib/services/crm-service";
import { hasPermission, mayAssignRole } from "@/lib/tenant/authorization";
import { resolveOrganizationContext } from "@/lib/tenant/api";

const suffix = `${Date.now()}_${Math.random().toString(36).slice(2)}`;

describe("organization authorization and tenant isolation", () => {
  const ids = {
    orgA: "org_test_a_" + suffix,
    orgB: "org_test_b_" + suffix,
    ownerA: "usr_owner_a_" + suffix,
    adminA: "usr_admin_a_" + suffix,
    agentA: "usr_agent_a_" + suffix,
    ownerB: "usr_owner_b_" + suffix,
    agentB: "usr_agent_b_" + suffix,
    businessA: "biz_a_" + suffix,
    businessB: "biz_b_" + suffix,
  };
  let leadBId = "";
  let conversationBId = "";
  let assignedConversationId = "";
  let unassignedConversationId = "";

  beforeAll(async () => {
    await seedWorkspace({ userId: ids.ownerA, email: `owner-a-${suffix}@example.test`, organizationId: ids.orgA, businessId: ids.businessA, name: "Organization A" });
    await seedWorkspace({ userId: ids.ownerB, email: `owner-b-${suffix}@example.test`, organizationId: ids.orgB, businessId: ids.businessB, name: "Organization B" });
    await Promise.all([
      seedUser({ id: ids.adminA, email: `admin-a-${suffix}@example.test`, name: "Admin A" }),
      seedUser({ id: ids.agentA, email: `agent-a-${suffix}@example.test`, name: "Agent A" }),
      seedUser({ id: ids.agentB, email: `agent-b-${suffix}@example.test`, name: "Agent B" }),
    ]);
    await tenantTransaction({ userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" }, (tx) => tx.organizationMember.createMany({ data: [
      { organizationId: ids.orgA, userId: ids.adminA, role: "ADMIN" }, { organizationId: ids.orgA, userId: ids.agentA, role: "AGENT" },
    ] }));
    await tenantTransaction({ userId: ids.ownerB, organizationId: ids.orgB, businessId: ids.businessB, role: "OWNER" }, (tx) => tx.organizationMember.create({ data: { organizationId: ids.orgB, userId: ids.agentB, role: "AGENT" } }));
    const leadB = await prisma.lead.create({
      data: { businessId: ids.businessB, phone: "+15550000001", name: "Private B lead" },
      select: { id: true },
    });
    leadBId = leadB.id;
    const conversationB = await prisma.conversation.create({
      data: { businessId: ids.businessB, customerPhone: "+15550000004" },
      select: { id: true },
    });
    conversationBId = conversationB.id;
    await prisma.message.create({
      data: {
        businessId: ids.businessB,
        conversationId: conversationB.id,
        direction: "INBOUND",
        role: "CUSTOMER",
        content: "Private organization B message",
      },
    });
    const assigned = await prisma.conversation.create({
      data: { businessId: ids.businessA, customerPhone: "+15550000002", assignedToUserId: ids.agentA },
      select: { id: true },
    });
    assignedConversationId = assigned.id;
    const unassigned = await prisma.conversation.create({
      data: { businessId: ids.businessA, customerPhone: "+15550000003" },
      select: { id: true },
    });
    unassignedConversationId = unassigned.id;
  });

  afterAll(async () => {
    await cleanupOrganizations([ids.orgA, ids.orgB], [ids.adminA, ids.agentA, ids.agentB]);
  });

  it("enforces the owner/admin/agent permission matrix", () => {
    expect(hasPermission("OWNER", "manageOrganization")).toBe(true);
    expect(hasPermission("ADMIN", "manageBusinessSettings")).toBe(true);
    expect(hasPermission("ADMIN", "manageOrganization")).toBe(false);
    expect(hasPermission("AGENT", "viewLeads")).toBe(false);
    expect(hasPermission("AGENT", "manageConversations")).toBe(true);
    expect(mayAssignRole("ADMIN", "AGENT")).toBe(true);
    expect(mayAssignRole("ADMIN", "ADMIN")).toBe(false);
    expect(mayAssignRole("AGENT", "AGENT")).toBe(false);
  });

  it("creates, reads, updates, and removes a member within the caller's organization", async () => {
    const contextA = { userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" as const };
    const member = await tenantTransaction(contextA, (tx) => addOrganizationMember(tx, contextA, { email: `agent-b-${suffix}@example.test`, role: "AGENT" }));
    expect(member.role).toBe("AGENT");

    const membersA = await tenantTransaction(contextA, (tx) => listOrganizationMembers(tx, contextA));
    expect(membersA.map((item) => item.user.id)).toContain(ids.agentB);
    expect(membersA.map((item) => item.user.id)).not.toContain(ids.ownerB);

    const updated = await tenantTransaction(contextA, (tx) => updateOrganizationMember(tx, contextA, member.id, "ADMIN"));
    expect(updated.role).toBe("ADMIN");

    await tenantTransaction(contextA, (tx) => removeOrganizationMember(tx, contextA, member.id));
    expect(await prisma.organizationMember.findUnique({ where: { id: member.id } })).toBeNull();
  });

  it("rejects role escalation and member IDs from another organization", async () => {
    await expect(
      tenantTransaction({ userId: ids.adminA, organizationId: ids.orgA, businessId: ids.businessA, role: "ADMIN" }, (tx) => addOrganizationMember(tx, { userId: ids.adminA, organizationId: ids.orgA, businessId: ids.businessA, role: "ADMIN" }, { email: `owner-b-${suffix}@example.test`, role: "ADMIN" })),
    ).rejects.toMatchObject({ status: 403 });

    const memberB = await prisma.organizationMember.findUniqueOrThrow({
      where: { organizationId_userId: { organizationId: ids.orgB, userId: ids.agentB } },
    });
    await expect(
      tenantTransaction({ userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" }, (tx) => updateOrganizationMember(tx, { userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" }, memberB.id, "ADMIN")),
    ).rejects.toMatchObject({ status: 404 });
  });

  it("prevents removal or demotion of the last owner", async () => {
    const owner = await prisma.organizationMember.findUniqueOrThrow({
      where: { organizationId_userId: { organizationId: ids.orgA, userId: ids.ownerA } },
    });
    const ownerContext = { userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" as const };
    await expect(
      tenantTransaction(ownerContext, (tx) => removeOrganizationMember(tx, ownerContext, owner.id)),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      tenantTransaction(ownerContext, (tx) => updateOrganizationMember(tx, ownerContext, owner.id, "ADMIN")),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      prisma.organizationMember.findUniqueOrThrow({ where: { id: owner.id } }),
    ).resolves.toMatchObject({ role: "OWNER" });
  });

  it("does not resolve a forged organization ID and scopes reads by the session tenant", async () => {
    expect(await tenantTransaction({ userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" }, (tx) => resolveOrganizationContext(tx, ids.ownerA, ids.orgB))).toBeNull();
    expect(await tenantTransaction({ userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" }, (tx) => resolveOrganizationContext(tx, ids.ownerA, ids.orgA))).not.toBeNull();

    const contextA = { userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" as const };
    const contextB = { userId: ids.ownerB, organizationId: ids.orgB, businessId: ids.businessB, role: "OWNER" as const };
    const [leadsA, leadsB] = await Promise.all([
      tenantTransaction(contextA, (tx) => listLeads(tx, contextA)),
      tenantTransaction(contextB, (tx) => listLeads(tx, contextB)),
    ]);
    expect(leadsA.map((lead) => lead.id)).not.toContain(leadBId);
    expect(leadsB.map((lead) => lead.id)).toContain(leadBId);
    const conversationsA = await tenantTransaction(contextA, (tx) => listConversations(tx, contextA, 50));
    const conversationsB = await tenantTransaction(contextB, (tx) => listConversations(tx, contextB, 50));
    expect(conversationsA.map((conversation) => conversation.id)).not.toContain(conversationBId);
    expect(conversationsB.map((conversation) => conversation.id)).toContain(conversationBId);

    await expect(
      tenantTransaction(contextA, (tx) => updateLeadStatus({
        tx,
        context: contextA,
        leadId: leadBId,
        status: "CONTACTED",
      })),
    ).rejects.toThrow("Lead not found.");
  });

  it("limits agents to conversations assigned to their own user ID", async () => {
    const context = { userId: ids.agentA, organizationId: ids.orgA, businessId: ids.businessA, role: "AGENT" as const };
    const conversations = await tenantTransaction(context, (tx) => listConversations(tx, context, 50, ids.agentA));
    expect(conversations.map((conversation) => conversation.id)).toEqual([assignedConversationId]);
    expect(conversations.map((conversation) => conversation.id)).not.toContain(unassignedConversationId);
  });
});
