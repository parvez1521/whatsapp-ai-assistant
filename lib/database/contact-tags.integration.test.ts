import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { cleanupOrganizations, seedWorkspace, tenantTransaction, type RlsFixtureContext } from "@/tests/rls-test-helpers";
import { changeContactTag, createContactTag, deleteContactTag, listContacts, updateContactTag } from "@/lib/services/contact-service";
import { hasPermission } from "@/lib/tenant/authorization";

const enabled = Boolean(process.env.RUNTIME_TEST_DATABASE_URL && process.env.WORKER_TEST_DATABASE_URL);
const suffix = randomUUID();
const orgIds = [`contact_tag_org_a_${suffix}`, `contact_tag_org_b_${suffix}`];
const contexts: RlsFixtureContext[] = [];
let contactA = "";
let tagA = "";

describe.skipIf(!enabled)("tenant contact tags", () => {
  beforeAll(async () => {
    for (const [index, orgId] of orgIds.entries()) {
      const seeded = await seedWorkspace({ userId: `ct_user_${index}_${suffix}`, email: `ct_${index}_${suffix}@example.test`, organizationId: orgId, businessId: `contact_tag_biz_${index}_${suffix}`, name: `Contact tag ${index}` });
      if (!seeded) throw new Error("Could not create contact-tag test workspace.");
      contexts.push({ userId: seeded.user.id, organizationId: orgId, businessId: seeded.business.id, role: "OWNER" });
    }
  });

  afterAll(async () => cleanupOrganizations(orgIds));

  it("creates unique business tags, supports idempotent assignment, filtering and deletion", async () => {
    const ctx = contexts[0];
    const created = await tenantTransaction(ctx, async (tx) => {
      const tag = await createContactTag(tx, ctx, { name: "  VIP   customer ", color: "#16a34a" });
      const contact = await tx.contact.create({ data: { businessId: ctx.businessId, phone: "+15551110001", name: "Asha Kumar" } });
      contactA = contact.id; tagA = tag.id;
      return { tag, contact };
    });
    expect(created.tag.name).toBe("VIP customer");
    await expect(tenantTransaction(ctx, (tx) => createContactTag(tx, ctx, { name: "vip customer" }))).rejects.toMatchObject({ code: "P2002" });
    await tenantTransaction(ctx, (tx) => changeContactTag(tx, ctx, { contactId: contactA, tagId: tagA, add: true }));
    await tenantTransaction(ctx, (tx) => changeContactTag(tx, ctx, { contactId: contactA, tagId: tagA, add: true }));
    const filtered = await tenantTransaction(ctx, (tx) => listContacts(tx, ctx, { search: "asha", tagId: tagA }));
    expect(filtered).toHaveLength(1);
    expect(filtered[0].tags.map((item) => item.name)).toEqual(["VIP customer"]);
    const renamed = await tenantTransaction(ctx, (tx) => updateContactTag(tx, ctx, tagA, { name: "Priority" }));
    expect(renamed.name).toBe("Priority");
    await tenantTransaction(ctx, (tx) => deleteContactTag(tx, ctx, tagA));
    const afterDelete = await tenantTransaction(ctx, (tx) => listContacts(tx, ctx, {}));
    expect(afterDelete[0].tags).toEqual([]);
  });

  it("rejects cross-tenant reads and tag assignments and restricts tag management to owners/admins", async () => {
    const ctxA = contexts[0]; const ctxB = contexts[1];
    const tag = await tenantTransaction(ctxB, (tx) => createContactTag(tx, ctxB, { name: "Tenant B" }));
    const contact = await tenantTransaction(ctxB, (tx) => tx.contact.create({ data: { businessId: ctxB.businessId, phone: "+15552220002" } }));
    expect(await tenantTransaction(ctxA, (tx) => tx.contact.findMany({ where: { id: contact.id } }))).toHaveLength(0);
    expect(await tenantTransaction(ctxA, (tx) => tx.contactTag.findMany({ where: { id: tag.id } }))).toHaveLength(0);
    await expect(tenantTransaction(ctxA, (tx) => changeContactTag(tx, ctxA, { contactId: contact.id, tagId: tag.id, add: true }))).rejects.toMatchObject({ status: 404 });
    expect(hasPermission("OWNER", "manageContactTags")).toBe(true);
    expect(hasPermission("ADMIN", "manageContactTags")).toBe(true);
    expect(hasPermission("AGENT", "manageContactTags")).toBe(false);
  });
});
