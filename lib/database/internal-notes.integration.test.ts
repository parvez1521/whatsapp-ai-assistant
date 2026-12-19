import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { cleanupOrganizations, fixturePrisma, seedWorkspace, tenantTransaction, type RlsFixtureContext } from "@/tests/rls-test-helpers";
import { createConversationNote } from "@/lib/services/conversation-service";

const enabled = Boolean(process.env.RUNTIME_TEST_DATABASE_URL && process.env.WORKER_TEST_DATABASE_URL);
const suffix = randomUUID();
const organizationId = `note_org_${suffix}`;
let context: RlsFixtureContext;
let conversationId = "";

describe.skipIf(!enabled)("private conversation notes", () => {
  beforeAll(async () => {
    const seeded = await seedWorkspace({ userId: `note_user_${suffix}`, email: `note_${suffix}@example.test`, organizationId, businessId: `note_biz_${suffix}`, name: "Note test" });
    if (!seeded) throw new Error("Could not create internal-note test workspace.");
    context = { userId: seeded.user.id, organizationId, businessId: seeded.business.id, role: "OWNER" };
    conversationId = (await fixturePrisma().conversation.create({ data: { businessId: context.businessId, customerPhone: "+15553330001" } })).id;
  });
  afterAll(async () => cleanupOrganizations([organizationId]));

  it("keeps notes out of customer messages and deduplicates retries", async () => {
    const first = await tenantTransaction(context, (tx) => createConversationNote(tx, { businessId: context.businessId, conversationId, content: "Call after 3pm.", idempotencyKey: `user-note:${suffix}`, source: "USER", authorUserId: context.userId }));
    const retry = await tenantTransaction(context, (tx) => createConversationNote(tx, { businessId: context.businessId, conversationId, content: "Call after 3pm.", idempotencyKey: `user-note:${suffix}`, source: "USER", authorUserId: context.userId }));
    expect(first.duplicate).toBe(false);
    expect(retry.duplicate).toBe(true);
    const data = await tenantTransaction(context, async (tx) => ({
      noteCount: await tx.conversationNote.count({ where: { businessId: context.businessId, conversationId } }),
      customerMessageCount: await tx.message.count({ where: { businessId: context.businessId, conversationId } }),
    }));
    expect(data).toEqual({ noteCount: 1, customerMessageCount: 0 });
  });

  it("rejects notes for a conversation outside the tenant scope", async () => {
    await expect(tenantTransaction(context, (tx) => createConversationNote(tx, { businessId: "other_business", conversationId, content: "Private", idempotencyKey: `cross:${suffix}`, source: "USER", authorUserId: context.userId }))).rejects.toMatchObject({ status: 404 });
  });
});
