import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cancelAppointmentInTx } from "@/lib/booking/appointment-service";
import { localDateTimeToUtc } from "@/lib/booking/slot-calculator";
import { executeBookingCreateRequestNode } from "@/lib/booking/workflow-booking-node";
import {
  cleanupOrganizations,
  seedWorkspace,
  tenantTransaction,
  workerTransaction,
  type RlsFixtureContext,
} from "@/tests/rls-test-helpers";

const suffix = randomUUID().slice(0, 8);
const orgId = `org_wf_bk_${suffix}`;
const bizId = `biz_wf_bk_${suffix}`;
const userId = `user_wf_bk_${suffix}`;
const ctx: RlsFixtureContext = { userId, organizationId: orgId, businessId: bizId, role: "OWNER" };

// Monday 2026-05-18 in UTC
const TEST_DATE = "2026-05-18";
const NOW = new Date("2026-05-17T00:00:00Z");

describe("workflow booking node + auto-confirm + in-app notifications", () => {
  let channelId = "";
  let conversationId = "";

  beforeAll(async () => {
    await seedWorkspace({ userId, email: `${userId}@example.test`, organizationId: orgId, businessId: bizId, name: `WF Bk ${suffix}` });
    await tenantTransaction(ctx, async (tx) => {
      const channel = await tx.whatsAppChannel.create({
        data: {
          businessId: bizId,
          phoneNumberId: `pn_wf_${suffix}`,
          displayPhoneNumber: "+15550009000",
          encryptedAccessToken: "fake-enc-token",
          connectionStatus: "CONNECTED",
        },
      });
      channelId = channel.id;
      await tx.businessScheduleRule.create({
        data: { organizationId: orgId, businessId: bizId, weekday: 1, startTime: "09:00", endTime: "11:00", enabled: true },
      });
      await tx.bookingSetting.create({
        data: { organizationId: orgId, businessId: bizId, slotDurationMinutes: 30, bufferMinutes: 0, minNoticeMinutes: 0, maxAdvanceDays: 30, capacityPerSlot: 1, autoConfirmEnabled: false },
      });
    });
    const conv = await workerTransaction({ ...ctx, channelId }, (tx) =>
      tx.conversation.create({
        data: {
          businessId: bizId,
          whatsappChannelId: channelId,
          customerPhone: "+15550009001",
          customerName: "Workflow Guest",
        },
      }),
    );
    conversationId = conv.id;
  });

  afterAll(async () => {
    await cleanupOrganizations([orgId], [userId]);
  });

  it("offers candidate slots and creates a pending request with notification when autoConfirmEnabled is false", async () => {
    const slotStart = localDateTimeToUtc(TEST_DATE, "09:00", "UTC");
    const slotEnd = localDateTimeToUtc(TEST_DATE, "09:30", "UTC");

    const result = await workerTransaction({ ...ctx, channelId }, (tx) =>
      executeBookingCreateRequestNode(tx, ctx, {
        conversationId,
        customerName: "Workflow Guest",
        customerPhone: "+15550009001",
        config: {
          serviceRequested: "Consultation",
          offerCandidateSlots: true,
          chosenSlotStartAt: slotStart.toISOString(),
          chosenSlotEndAt: slotEnd.toISOString(),
        },
        now: NOW,
      }),
    );

    expect(result.confirmationRequired).toBe(true);
    expect(result.appointmentConfirmed).toBe(false);
    expect(result.offeredSlots?.length).toBeGreaterThan(0);

    const notifications = await tenantTransaction(ctx, (tx) =>
      tx.businessNotification.findMany({ where: { businessId: bizId }, select: { type: true, title: true } }),
    );
    expect(notifications.some((n) => n.type === "NEW_BOOKING_REQUEST")).toBe(true);
  });

  it("auto-confirms through conflict-safe service when enabled, handles conflicts, and notifies on confirm/cancel", async () => {
    const slotStart = localDateTimeToUtc(TEST_DATE, "09:30", "UTC");
    const slotEnd = localDateTimeToUtc(TEST_DATE, "10:00", "UTC");

    await tenantTransaction(ctx, (tx) =>
      tx.bookingSetting.update({ where: { businessId: bizId }, data: { autoConfirmEnabled: true } }),
    );

    const conv2 = await workerTransaction({ ...ctx, channelId }, (tx) =>
      tx.conversation.create({
        data: { businessId: bizId, whatsappChannelId: channelId, customerPhone: "+15550009002", customerName: "Auto Guest" },
      }),
    );

    const confirmed = await workerTransaction({ ...ctx, channelId }, (tx) =>
      executeBookingCreateRequestNode(tx, ctx, {
        conversationId: conv2.id,
        customerName: "Auto Guest",
        customerPhone: "+15550009002",
        config: {
          serviceRequested: "Checkup",
          chosenSlotStartAt: slotStart.toISOString(),
          chosenSlotEndAt: slotEnd.toISOString(),
        },
        now: NOW,
      }),
    );

    expect(confirmed.appointmentConfirmed).toBe(true);
    expect(confirmed.confirmationRequired).toBe(false);
    expect(confirmed.appointmentId).toBeTruthy();

    // Second workflow trying the same full slot hits conflict-safe fallback without double-booking
    const conv3 = await workerTransaction({ ...ctx, channelId }, (tx) =>
      tx.conversation.create({
        data: { businessId: bizId, whatsappChannelId: channelId, customerPhone: "+15550009003", customerName: "Conflict Guest" },
      }),
    );

    const conflicted = await workerTransaction({ ...ctx, channelId }, (tx) =>
      executeBookingCreateRequestNode(tx, ctx, {
        conversationId: conv3.id,
        customerName: "Conflict Guest",
        customerPhone: "+15550009003",
        config: {
          serviceRequested: "Checkup",
          chosenSlotStartAt: slotStart.toISOString(),
          chosenSlotEndAt: slotEnd.toISOString(),
        },
        now: NOW,
      }),
    );

    expect(conflicted.appointmentConfirmed).toBe(false);
    expect(conflicted.confirmationRequired).toBe(true);
    expect(conflicted.conflictReason).toContain("unavailable");

    // Cancel the confirmed appointment and verify confirm + cancel notifications exist
    await tenantTransaction(ctx, (tx) =>
      cancelAppointmentInTx(tx, ctx, { appointmentId: confirmed.appointmentId! }, NOW),
    );

    const notifications = await tenantTransaction(ctx, (tx) =>
      tx.businessNotification.findMany({ where: { businessId: bizId }, select: { title: true } }),
    );
    const titles = notifications.map((n) => n.title);
    expect(titles).toContain("Appointment confirmed");
    expect(titles).toContain("Appointment cancelled");
  });
});
