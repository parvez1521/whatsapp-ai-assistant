import { describe, expect, it } from "vitest";

import { buildReminderBodyParams, planReminderTimes, reminderIdempotencyKey } from "@/lib/booking/appointment-reminders";

const now = new Date("2026-12-23T10:00:00Z");

describe("planReminderTimes", () => {
  it("plans 24h and 2h reminders for a booking days ahead", () => {
    const start = new Date("2026-12-25T10:00:00Z");
    const planned = planReminderTimes(start, now);
    expect(planned.map((p) => p.offsetHours)).toEqual([24, 2]);
    expect(planned[0].sendAt.toISOString()).toBe("2026-12-24T10:00:00.000Z");
    expect(planned[1].sendAt.toISOString()).toBe("2026-12-25T08:00:00.000Z");
  });

  it("only plans the 2h reminder when booked inside 24h", () => {
    const planned = planReminderTimes(new Date("2026-12-23T20:00:00Z"), now);
    expect(planned.map((p) => p.offsetHours)).toEqual([2]);
  });

  it("plans one immediate reminder when booked inside 2h but comfortably ahead", () => {
    const planned = planReminderTimes(new Date("2026-12-23T11:00:00Z"), now);
    expect(planned).toEqual([{ offsetHours: 0, sendAt: now }]);
  });

  it("plans nothing for imminent or past appointments", () => {
    expect(planReminderTimes(new Date("2026-12-23T10:10:00Z"), now)).toEqual([]);
    expect(planReminderTimes(new Date("2026-12-23T09:00:00Z"), now)).toEqual([]);
  });
});

describe("buildReminderBodyParams", () => {
  const input = {
    customerName: "Parvez",
    serviceRequested: "Haircut",
    startAt: new Date("2026-12-25T12:30:00Z"),
    timezone: "Asia/Kolkata",
    businessName: "Test Salon",
  };

  it("fills params in name/service/date/time/business order", () => {
    const params = buildReminderBodyParams([{ type: "BODY", text: "Hi {{1}}, {{2}} on {{3}} at {{4}} - {{5}}" }], input);
    expect(params[0]).toBe("Parvez");
    expect(params[1]).toBe("Haircut");
    expect(params[2]).toContain("25");
    expect(params[3]).toContain("6:00");
    expect(params[4]).toBe("Test Salon");
  });

  it("trims to the template placeholder count and falls back for missing fields", () => {
    const params = buildReminderBodyParams(
      [{ type: "BODY", text: "Hi {{1}}, reminder for {{2}}" }],
      { ...input, customerName: null, serviceRequested: null },
    );
    expect(params).toEqual(["Customer", "appointment"]);
  });
});

describe("reminderIdempotencyKey", () => {
  it("differs after reschedule so fresh reminders can queue", () => {
    const a = reminderIdempotencyKey("appt1", 24, new Date("2026-12-25T10:00:00Z"));
    const b = reminderIdempotencyKey("appt1", 24, new Date("2026-12-26T10:00:00Z"));
    expect(a).not.toBe(b);
    expect(a.startsWith("appointment-reminder:appt1:")).toBe(true);
  });
});
