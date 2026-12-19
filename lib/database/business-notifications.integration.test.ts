import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { addFixtureMember, cleanupOrganizations, fixturePrisma, seedUser, seedWorkspace, tenantTransaction, workerTransaction, type RlsFixtureContext } from "@/tests/rls-test-helpers";
import { createWorkflowNotifications, listBusinessNotifications, markBusinessNotificationsRead } from "@/lib/services/notification-service";

const enabled = Boolean(process.env.RUNTIME_TEST_DATABASE_URL && process.env.WORKER_TEST_DATABASE_URL);
const suffix = randomUUID();
const organizationId = `notif_org_${suffix}`;
let context: RlsFixtureContext;
let conversationId = "";
let channelId = "";
let adminUserId = "";

const createInput = () => ({ conversationId, executionId: `notif_execution_${suffix}`, nodeId: "notify", title: "Follow up", body: "A customer needs a call.", audience: "OWNERS_ADMINS" as const });

describe.skipIf(!enabled)("tenant business notifications", () => {
  beforeAll(async () => {
    const seeded = await seedWorkspace({ userId: `notif_owner_${suffix}`, email: `notif_owner_${suffix}@example.test`, organizationId, businessId: `notif_business_${suffix}`, name: "Notification test" });
    if (!seeded) throw new Error("Notification test workspace could not be created.");
    context = { userId: seeded.user.id, organizationId, businessId: seeded.business.id, role: "OWNER" };
    const admin = await seedUser({ id: `notif_admin_${suffix}`, email: `notif_admin_${suffix}@example.test` });
    if (!admin) throw new Error("Notification test admin could not be created.");
    adminUserId = admin.id;
    await addFixtureMember(context, adminUserId, "ADMIN");
    const db = fixturePrisma();
    channelId = `notif_channel_${suffix}`;
    await db.whatsAppChannel.create({ data: { id: channelId, businessId: context.businessId, phoneNumberId: `notif_phone_${suffix}`, connectionStatus: "CONNECTED" } });
    context.channelId = channelId;
    conversationId = (await db.conversation.create({ data: { businessId: context.businessId, whatsappChannelId: channelId, customerPhone: "+15556660001" } })).id;
  });
  afterAll(async () => cleanupOrganizations([organizationId]));

  it("creates role-targeted notifications once and scopes read/unread state to the recipient", async () => {
    const first = await workerTransaction(context, (tx) => createWorkflowNotifications(tx, { organizationId, businessId: context.businessId, channelId }, createInput()));
    const retry = await workerTransaction(context, (tx) => createWorkflowNotifications(tx, { organizationId, businessId: context.businessId, channelId }, createInput()));
    expect(first).toEqual({ recipients: 2, created: 2 });
    expect(retry).toEqual({ recipients: 2, created: 0 });

    const ownerList = await tenantTransaction(context, (tx) => listBusinessNotifications(tx, context));
    expect(ownerList.items).toHaveLength(1);
    expect(ownerList.unreadCount).toBe(1);
    await tenantTransaction(context, (tx) => markBusinessNotificationsRead(tx, context, { all: true }));
    const ownerRead = await tenantTransaction(context, (tx) => listBusinessNotifications(tx, context));
    expect(ownerRead.unreadCount).toBe(0);

    const adminContext = { ...context, userId: adminUserId, role: "ADMIN" as const };
    const adminList = await tenantTransaction(adminContext, (tx) => listBusinessNotifications(tx, adminContext));
    expect(adminList.items).toHaveLength(1);
    expect(adminList.unreadCount).toBe(1);
  });

  it("does not expose worker notifications to a different organization", async () => {
    const otherId = `notif_other_org_${suffix}`;
    const other = await seedWorkspace({ userId: `notif_other_owner_${suffix}`, email: `notif_other_${suffix}@example.test`, organizationId: otherId, businessId: `notif_other_business_${suffix}`, name: "Other notification tenant" });
    if (!other) throw new Error("Second notification workspace could not be created.");
    const otherContext = { userId: other.user.id, organizationId: otherId, businessId: other.business.id, role: "OWNER" as const };
    try {
      const visible = await tenantTransaction(otherContext, (tx) => listBusinessNotifications(tx, otherContext));
      expect(visible.items).toHaveLength(0);
      expect(visible.unreadCount).toBe(0);
    } finally {
      await cleanupOrganizations([otherId]);
    }
  });
});
