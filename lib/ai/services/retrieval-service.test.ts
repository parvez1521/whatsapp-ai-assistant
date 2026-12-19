import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { createKnowledgeDocument, deleteKnowledgeDocument, replaceKnowledgeDocument } from "@/lib/ai/services/knowledge-service";
import { searchBusinessKnowledge } from "@/lib/ai/services/retrieval-service";
import { cleanupOrganizations, seedWorkspace, tenantTransaction, type RlsFixtureContext } from "@/tests/rls-test-helpers";

const suffix = randomUUID();
const ids = { orgA: `retrieval-org-a-${suffix}`, orgB: `retrieval-org-b-${suffix}`, businessA: `retrieval-business-a-${suffix}`, businessB: `retrieval-business-b-${suffix}`, ownerA: `retrieval-owner-a-${suffix}`, ownerB: `retrieval-owner-b-${suffix}` };
const contextA: RlsFixtureContext = { userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" };
const contextB: RlsFixtureContext = { userId: ids.ownerB, organizationId: ids.orgB, businessId: ids.businessB, role: "OWNER" };

describe("tenant-scoped knowledge retrieval", () => {
  afterAll(async () => { await cleanupOrganizations([ids.orgA, ids.orgB], [ids.ownerA, ids.ownerB]); });

  it("only retrieves enabled chunks for the requested business", async () => {
    await seedWorkspace({ userId: ids.ownerA, email: `${ids.ownerA}@example.test`, organizationId: ids.orgA, businessId: ids.businessA, name: "Food Demo" });
    await seedWorkspace({ userId: ids.ownerB, email: `${ids.ownerB}@example.test`, organizationId: ids.orgB, businessId: ids.businessB, name: "Salon Demo" });
    const docA = await tenantTransaction(contextA, (tx) => createKnowledgeDocument({ tx, context: contextA, title: "Menu", sourceType: "TEXT", content: "Biriyani costs 250 rupees." }));
    await tenantTransaction(contextB, (tx) => createKnowledgeDocument({ tx, context: contextB, title: "Services", sourceType: "TEXT", content: "Haircut costs 500 rupees." }));

    expect(await tenantTransaction(contextA, (tx) => searchBusinessKnowledge(tx, contextA, "Biriyani"))).toEqual(expect.arrayContaining([expect.objectContaining({ content: "Biriyani costs 250 rupees." })]));
    expect(await tenantTransaction(contextB, (tx) => searchBusinessKnowledge(tx, contextB, "Biriyani"))).toEqual([]);
    await tenantTransaction(contextA, (tx) => replaceKnowledgeDocument({ tx, context: contextA, documentId: docA.id, data: { enabled: false } }));
    expect(await tenantTransaction(contextA, (tx) => searchBusinessKnowledge(tx, contextA, "Biriyani"))).toEqual([]);
    await tenantTransaction(contextA, (tx) => replaceKnowledgeDocument({ tx, context: contextA, documentId: docA.id, data: { enabled: true } }));
    await tenantTransaction(contextA, (tx) => deleteKnowledgeDocument(tx, contextA, docA.id));
    expect(await tenantTransaction(contextA, (tx) => searchBusinessKnowledge(tx, contextA, "Biriyani"))).toEqual([]);
  });
});
