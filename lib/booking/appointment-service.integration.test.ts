import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  BookingConflictError,
  BookingNotFoundError,
  cancelAppointmentInTx,
  confirmAppointmentInTx,
  getBusinessAvailability,
  rescheduleAppointmentInTx,
} from "@/lib/booking/appointment-service";
import { localDateTimeToUtc } from "@/lib/booking/slot-calculator";
import {
  addFixtureMember,
  cleanupOrganizations,
  seedUser,
  seedWorkspace,
  tenantTransaction,
  type RlsFixtureContext,
} from "@/tests/rls-test-helpers";

const suffix = randomUUID().slice(0, 8);
const orgA = `org_bk_a_${suffix}`;
const orgB = `org_bk_b_${suffix}`;
const bizA = `biz_bk_a_${suffix}`;
const bizB = `biz_bk_b_${suffix}`;
const userA = `user_bk_a_${suffix}`;
const userB = `user_bk_b_${suffix}`;
const agentA = `agent_bk_a_${suffix}`;

const ctxA: RlsFixtureContext = { userId: userA, organizationId: orgA, businessId: bizA, role: "OWNER" };
const ctxB: RlsFixtureContext = { userId: userB, organizationId: orgB, businessId: bizB, role: "OWNER" };
const ctxAgentA: RlsFixtureContext = { userId: agentA, organizationId: orgA, businessId: bizA, role: "AGENT" };

// Monday 2026-05-18 in UTC
const TEST_DATE = "2026-05-18";
const NOW = new Date("2026-05-17T00:00:00Z");

describe("booking appointment service & RLS isolation", () => {
  beforeAll(async () => {
    await seedWorkspace({ userId: userA, email: `${userA}@example.test`, organizationId: orgA, businessId: bizA, name: `Bk A ${suffix}` });
    await seedWorkspace({ userId: userB, email: `${userB}@example.test`, organizationId: orgB, businessId: bizB, name: `Bk B ${suffix}` });
    await seedUser({ id: agentA, email: `${agentA}@example.test` });
    await addFixtureMember(ctxA, agentA, "AGENT");

    await tenantTransaction(ctxA, async (tx) => {
      await tx.businessScheduleRule.create({
        data: { organizationId: orgA, businessId: bizA, weekday: 1, startTime: "09:00", endTime: "11:00", enabled: true },
      });
      await tx.businessScheduleException.create({
        data: { organizationId: orgA, businessId: bizA, date: new Date("2026-05-25T00:00:00Z"), isClosed: true, reason: "Holiday" },
      });
      await tx.bookingSetting.create({
        data: { organizationId: orgA, businessId: bizA, slotDurationMinutes: 30, bufferMinutes: 0, minNoticeMinutes: 0, maxAdvanceDays: 30, capacityPerSlot: 1 },
      });
    });

    await tenantTransaction(ctxB, async (tx) => {
      await tx.businessScheduleRule.create({
        data: { organizationId: orgB, businessId: bizB, weekday: 1, startTime: "09:00", endTime: "11:00", enabled: true },
      });
      await tx.bookingSetting.create({
        data: { organizationId: orgB, businessId: bizB, slotDurationMinutes: 30, bufferMinutes: 0, minNoticeMinutes: 0, maxAdvanceDays: 30, capacityPerSlot: 1 },
      });
    });
  });

  afterAll(async () => {
    await cleanupOrganizations([orgA, orgB], [userA, userB, agentA]);
  });

  it("serializes concurrent confirmations for the last slot so exactly one wins", async () => {
    const startAt = localDateTimeToUtc(TEST_DATE, "09:00", "UTC");
    const endAt = localDateTimeToUtc(TEST_DATE, "09:30", "UTC");

    const results = await Promise.allSettled([
      tenantTransaction(ctxA, (tx) =>
        confirmAppointmentInTx(tx, ctxA, { customerPhone: "+15550001001", customerName: "Alice", startAt, endAt }, NOW),
      ),
      tenantTransaction(ctxA, (tx) =>
        confirmAppointmentInTx(tx, ctxA, { customerPhone: "+15550001002", customerName: "Bob", startAt, endAt }, NOW),
      ),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r) => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(BookingConflictError);
  });

  it("frees the old slot on reschedule and frees the slot on cancel", async () => {
    const slot1Start = localDateTimeToUtc(TEST_DATE, "09:30", "UTC");
    const slot1End = localDateTimeToUtc(TEST_DATE, "10:00", "UTC");
    const slot2Start = localDateTimeToUtc(TEST_DATE, "10:00", "UTC");
    const slot2End = localDateTimeToUtc(TEST_DATE, "10:30", "UTC");

    const appt = await tenantTransaction(ctxA, (tx) =>
      confirmAppointmentInTx(tx, ctxA, { customerPhone: "+15550001003", customerName: "Carol", startAt: slot1Start, endAt: slot1End }, NOW),
    );

    // Reschedule from 09:30 to 10:00
    await tenantTransaction(ctxA, (tx) =>
      rescheduleAppointmentInTx(tx, ctxA, { appointmentId: appt.id, startAt: slot2Start, endAt: slot2End }, NOW),
    );

    // 09:30 should now be free for another customer
    const replacement = await tenantTransaction(ctxA, (tx) =>
      confirmAppointmentInTx(tx, ctxA, { customerPhone: "+15550001004", customerName: "Dan", startAt: slot1Start, endAt: slot1End }, NOW),
    );
    expect(replacement.status).toBe("CONFIRMED");

    // Cancel 10:00 appointment and verify 10:00 is available again
    const cancelled = await tenantTransaction(ctxA, (tx) => cancelAppointmentInTx(tx, ctxA, { appointmentId: appt.id }, NOW));
    expect(cancelled.appointment.status).toBe("CANCELLED");

    const avail = await tenantTransaction(ctxA, (tx) =>
      getBusinessAvailability(tx, ctxA, { fromDate: TEST_DATE, toDate: TEST_DATE, now: NOW }),
    );
    expect(avail.slots.some((s) => s.localStartTime === "10:00")).toBe(true);
  });

  it("enforces RLS tenant isolation on all new tables and rejects cross-tenant confirm/reschedule/cancel", async () => {
    const reqA = await tenantTransaction(ctxA, (tx) =>
      tx.bookingRequest.create({ data: { businessId: bizA, phone: "+15550001005", name: "Eve" } }),
    );
    const slotStart = localDateTimeToUtc(TEST_DATE, "10:30", "UTC");
    const slotEnd = localDateTimeToUtc(TEST_DATE, "11:00", "UTC");
    const apptA = await tenantTransaction(ctxA, (tx) =>
      confirmAppointmentInTx(tx, ctxA, { bookingRequestId: reqA.id, customerPhone: "+15550001005", startAt: slotStart, endAt: slotEnd }, NOW),
    );

    // Tenant B sees zero of Tenant A's schedule rules/exceptions/settings/appointments
    const bReads = await tenantTransaction(ctxB, async (tx) => ({
      rules: await tx.businessScheduleRule.findMany({ where: { businessId: bizA } }),
      exceptions: await tx.businessScheduleException.findMany({ where: { businessId: bizA } }),
      settings: await tx.bookingSetting.findMany({ where: { businessId: bizA } }),
      appointments: await tx.bookingAppointment.findMany({ where: { businessId: bizA } }),
    }));
    expect(bReads.rules).toHaveLength(0);
    expect(bReads.exceptions).toHaveLength(0);
    expect(bReads.settings).toHaveLength(0);
    expect(bReads.appointments).toHaveLength(0);

    // Tenant B cannot insert into Tenant A's business
    await expect(
      tenantTransaction(ctxB, (tx) =>
        tx.bookingAppointment.create({
          data: { organizationId: orgA, businessId: bizA, customerPhone: "+15550001099", startAt: slotStart, endAt: slotEnd },
        }),
      ),
    ).rejects.toBeDefined();

    // AGENT cannot write schedule/exception/setting
    await expect(
      tenantTransaction(ctxAgentA, (tx) =>
        tx.bookingSetting.update({ where: { businessId: bizA }, data: { bufferMinutes: 10 } }),
      ),
    ).rejects.toBeDefined();

    // Cross-tenant confirm / reschedule / cancel rejected with BookingNotFoundError
    await expect(
      tenantTransaction(ctxB, (tx) =>
        confirmAppointmentInTx(tx, ctxB, { bookingRequestId: reqA.id, customerPhone: "+15550001005", startAt: slotStart, endAt: slotEnd }, NOW),
      ),
    ).rejects.toBeInstanceOf(BookingNotFoundError);

    await expect(
      tenantTransaction(ctxB, (tx) =>
        rescheduleAppointmentInTx(tx, ctxB, { appointmentId: apptA.id, startAt: slotStart, endAt: slotEnd }, NOW),
      ),
    ).rejects.toBeInstanceOf(BookingNotFoundError);

    await expect(
      tenantTransaction(ctxB, (tx) => cancelAppointmentInTx(tx, ctxB, { appointmentId: apptA.id }, NOW)),
    ).rejects.toBeInstanceOf(BookingNotFoundError);
  });
});
