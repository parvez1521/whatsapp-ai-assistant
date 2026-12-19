import { describe, expect, it, vi } from "vitest";
import { createDomainEventNotifications } from "@/lib/services/notification-service";

describe("domain notification persistence", () => {
  it("targets organization administrators and uses per-event, per-recipient deduplication", async () => {
    const createMany = vi.fn().mockResolvedValue({ count: 2 });
    const findMembers = vi.fn().mockResolvedValue([{ userId: "owner" }, { userId: "admin" }]);
    const tx = {
      organizationMember: { findMany: findMembers },
      businessNotification: { createMany },
    } as never;
    const result = await createDomainEventNotifications(tx, {
      organizationId: "org-a", businessId: "biz-a", conversationId: "conversation-a", eventKey: "lead-created:lead-a",
      type: "NEW_LEAD", title: "New lead", body: "Review a lead", href: "/conversations/conversation-a",
    });
    expect(result).toEqual({ recipients: 2, created: 2 });
    expect(findMembers).toHaveBeenCalledWith({ where: { organizationId: "org-a", role: { in: ["OWNER", "ADMIN"] } }, select: { userId: true } });
    expect(createMany).toHaveBeenCalledWith(expect.objectContaining({ skipDuplicates: true, data: expect.arrayContaining([
      expect.objectContaining({ organizationId: "org-a", businessId: "biz-a", recipientUserId: "owner", idempotencyKey: "domain:lead-created:lead-a:owner" }),
    ]) }));
  });

  it("restricts assignment notifications to valid organization members in the requested audience", async () => {
    const createMany = vi.fn().mockResolvedValue({ count: 1 });
    const findMembers = vi.fn().mockResolvedValue([{ userId: "agent-a" }]);
    const tx = {
      organizationMember: { findMany: findMembers },
      businessNotification: { createMany },
    } as never;
    await createDomainEventNotifications(tx, {
      organizationId: "org-a", businessId: "biz-a", conversationId: "conversation-a", eventKey: "assigned:history-a",
      type: "CONVERSATION_ASSIGNED", title: "Assigned", body: "Assigned to you", href: "/conversations/conversation-a", recipientUserIds: ["agent-a"],
    });
    expect(findMembers).toHaveBeenCalledWith({ where: { organizationId: "org-a", userId: { in: ["agent-a"] } }, select: { userId: true } });
  });
});
