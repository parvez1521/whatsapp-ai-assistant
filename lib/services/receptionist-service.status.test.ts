import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  context: { organizationId: "org-a", businessId: "business-a", channelId: "channel-a" },
  message: {
    id: "message-a", conversationId: "conversation-a", deliveryStatus: "AMBIGUOUS",
    metadata: { sendErrorCode: "meta_mock_accepted_then_timeout" }, channelMessageId: null as string | null,
  },
  messageFindFirst: vi.fn(),
  jobFindMany: vi.fn(),
  messageUpdateMany: vi.fn(),
  jobUpdateMany: vi.fn(),
}));

vi.mock("@/lib/database/worker-tenant-context", () => ({
  withWorkerChannelContext: async (_phoneNumberId: string, operation: (tx: unknown, context: typeof state.context) => Promise<unknown>) =>
    operation({
      message: { findFirst: state.messageFindFirst, updateMany: state.messageUpdateMany },
      outboundMessageJob: { findMany: state.jobFindMany, updateMany: state.jobUpdateMany },
    }, state.context),
}));

import { applyWhatsAppStatusUpdates } from "@/lib/services/receptionist-service";

describe("ambiguous WhatsApp status reconciliation", () => {
  beforeEach(() => {
    state.message.channelMessageId = null;
    state.message.deliveryStatus = "AMBIGUOUS";
    state.messageFindFirst.mockReset().mockResolvedValue(null);
    state.jobFindMany.mockReset().mockResolvedValue([{ id: "job-a", message: state.message }]);
    state.messageUpdateMany.mockReset().mockResolvedValue({ count: 1 });
    state.jobUpdateMany.mockReset().mockResolvedValue({ count: 1 });
  });

  it("rehydrates JSON timestamps and links one matching ambiguous job", async () => {
    const providerTimestamp = new Date("2026-12-17T07:20:18.000Z").toISOString();
    const updated = await applyWhatsAppStatusUpdates([{
      phoneNumberId: "phone-a",
      externalMessageId: "wamid.provider.accepted",
      recipientPhone: "15551234568",
      status: "delivered",
      // The queue JSON parser returns ISO strings although the normalized ingress type uses Date.
      providerTimestamp: providerTimestamp as unknown as Date,
    }]);

    expect(updated).toBe(1);
    expect(state.jobFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ sendStartedAt: {
        gte: new Date("2026-12-17T07:15:18.000Z"),
        lte: new Date("2026-12-17T07:25:18.000Z"),
      } }),
    }));
    expect(state.messageUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ channelMessageId: "wamid.provider.accepted" }),
    }));
    expect(state.jobUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: "SENT", sentAt: new Date(providerTimestamp) }),
    }));
  });
});
