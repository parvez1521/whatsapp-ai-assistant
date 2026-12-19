import { describe, expect, it } from "vitest";
import {
  calculateCandidateSlots,
  localDateTimeToUtc,
  type BookingSettingInput,
  type ScheduleRuleInput,
} from "./slot-calculator";

const BASE_SETTINGS: BookingSettingInput = {
  slotDurationMinutes: 30,
  bufferMinutes: 0,
  minNoticeMinutes: 0,
  maxAdvanceDays: 30,
  capacityPerSlot: 1,
};

const MON_TO_FRI_RULES: ScheduleRuleInput[] = [
  { weekday: 0, startTime: "09:00", endTime: "17:00", enabled: false },
  { weekday: 1, startTime: "09:00", endTime: "11:00", enabled: true },
  { weekday: 2, startTime: "09:00", endTime: "11:00", enabled: true },
  { weekday: 3, startTime: "09:00", endTime: "11:00", enabled: true },
  { weekday: 4, startTime: "09:00", endTime: "11:00", enabled: true },
  { weekday: 5, startTime: "09:00", endTime: "11:00", enabled: true },
  { weekday: 6, startTime: "09:00", endTime: "17:00", enabled: false },
];

describe("calculateCandidateSlots", () => {
  it("generates slots for enabled weekdays and skips closed days in a normal week", () => {
    // 2026-05-15 is Friday, 2026-05-16 is Saturday (closed), 2026-05-17 is Sunday (closed), 2026-05-18 is Monday
    const slots = calculateCandidateSlots({
      timezone: "UTC",
      fromDate: "2026-05-15",
      toDate: "2026-05-18",
      now: new Date("2026-05-14T00:00:00Z"),
      scheduleRules: MON_TO_FRI_RULES,
      exceptions: [],
      settings: BASE_SETTINGS,
      confirmedBookings: [],
    });

    expect(slots.map((s) => `${s.localDate} ${s.localStartTime}-${s.localEndTime}`)).toEqual([
      "2026-05-15 09:00-09:30",
      "2026-05-15 09:30-10:00",
      "2026-05-15 10:00-10:30",
      "2026-05-15 10:30-11:00",
      "2026-05-18 09:00-09:30",
      "2026-05-18 09:30-10:00",
      "2026-05-18 10:00-10:30",
      "2026-05-18 10:30-11:00",
    ]);
  });

  it("applies closed and custom-hours schedule exceptions over weekly rules", () => {
    // 2026-05-15 Friday closed by exception; 2026-05-16 Saturday opened with custom hours
    const slots = calculateCandidateSlots({
      timezone: "UTC",
      fromDate: "2026-05-15",
      toDate: "2026-05-16",
      now: new Date("2026-05-14T00:00:00Z"),
      scheduleRules: MON_TO_FRI_RULES,
      exceptions: [
        { date: "2026-05-15", isClosed: true },
        { date: "2026-05-16", isClosed: false, startTime: "10:00", endTime: "11:00" },
      ],
      settings: BASE_SETTINGS,
      confirmedBookings: [],
    });

    expect(slots.map((s) => `${s.localDate} ${s.localStartTime}-${s.localEndTime}`)).toEqual([
      "2026-05-16 10:00-10:30",
      "2026-05-16 10:30-11:00",
    ]);
  });

  it("enforces bufferMinutes between slots and around confirmed bookings", () => {
    const slots = calculateCandidateSlots({
      timezone: "UTC",
      fromDate: "2026-05-18",
      toDate: "2026-05-18",
      now: new Date("2026-05-17T00:00:00Z"),
      scheduleRules: [{ weekday: 1, startTime: "09:00", endTime: "11:30", enabled: true }],
      exceptions: [],
      settings: { ...BASE_SETTINGS, slotDurationMinutes: 30, bufferMinutes: 15 },
      confirmedBookings: [
        {
          startAt: new Date("2026-05-18T09:45:00Z"),
          endAt: new Date("2026-05-18T10:15:00Z"),
        },
      ],
    });

    // Step is 45m: 09:00-09:30 (conflicts with 09:45 - 15m = 09:30? Wait: 09:30 == 09:30, strict overlap < / > so 09:00-09:30 is allowed!),
    // 09:45-10:15 (booked), 10:30-11:00 (allowed since 10:15 + 15m = 10:30)
    expect(slots.map((s) => `${s.localStartTime}-${s.localEndTime}`)).toEqual([
      "09:00-09:30",
      "10:30-11:00",
    ]);
  });

  it("filters out slots violating minNoticeMinutes and maxAdvanceDays", () => {
    const now = new Date("2026-05-18T09:10:00Z");
    const slots = calculateCandidateSlots({
      timezone: "UTC",
      fromDate: "2026-05-18",
      toDate: "2026-05-21",
      now,
      scheduleRules: [
        { weekday: 1, startTime: "09:00", endTime: "11:00", enabled: true }, // May 18
        { weekday: 3, startTime: "09:00", endTime: "10:00", enabled: true }, // May 20
        { weekday: 4, startTime: "09:00", endTime: "10:00", enabled: true }, // May 21
      ],
      exceptions: [],
      settings: {
        ...BASE_SETTINGS,
        minNoticeMinutes: 60, // earliest = 10:10 on May 18
        maxAdvanceDays: 2, // latest = 2026-05-20T09:10:00Z
      },
      confirmedBookings: [],
    });

    expect(slots.map((s) => `${s.localDate} ${s.localStartTime}`)).toEqual([
      "2026-05-18 10:30",
      "2026-05-20 09:00",
    ]);
  });

  it("handles DST spring-forward and fall-back transitions accurately in America/New_York", () => {
    // Spring-forward: 2026-03-08 (Sunday), 02:00 EST -> 03:00 EDT (01:00-05:00 local = 3 elapsed hours)
    const springSlots = calculateCandidateSlots({
      timezone: "America/New_York",
      fromDate: "2026-03-08",
      toDate: "2026-03-08",
      now: new Date("2026-03-07T00:00:00Z"),
      scheduleRules: [{ weekday: 0, startTime: "01:00", endTime: "05:00", enabled: true }],
      exceptions: [],
      settings: { ...BASE_SETTINGS, slotDurationMinutes: 60 },
      confirmedBookings: [],
    });

    expect(springSlots.map((s) => `${s.localStartTime}-${s.localEndTime}`)).toEqual([
      "01:00-03:00",
      "03:00-04:00",
      "04:00-05:00",
    ]);
    expect(springSlots.every((s) => s.endAt.getTime() - s.startAt.getTime() === 3_600_000)).toBe(true);

    // Fall-back: 2026-11-01 (Sunday), 02:00 EDT -> 01:00 EST (00:00-04:00 local = 5 elapsed hours)
    const fallSlots = calculateCandidateSlots({
      timezone: "America/New_York",
      fromDate: "2026-11-01",
      toDate: "2026-11-01",
      now: new Date("2026-10-31T00:00:00Z"),
      scheduleRules: [{ weekday: 0, startTime: "00:00", endTime: "04:00", enabled: true }],
      exceptions: [],
      settings: { ...BASE_SETTINGS, slotDurationMinutes: 60 },
      confirmedBookings: [],
    });

    expect(fallSlots).toHaveLength(5);
    expect(fallSlots[0]?.startAt.toISOString()).toBe("2026-11-01T04:00:00.000Z");
    expect(fallSlots[4]?.endAt.toISOString()).toBe("2026-11-01T09:00:00.000Z");
  });

  it("tracks remainingCapacity and excludes slots when capacity is full", () => {
    const slot0900Start = localDateTimeToUtc("2026-05-18", "09:00", "Asia/Kolkata");
    const slot0900End = localDateTimeToUtc("2026-05-18", "09:30", "Asia/Kolkata");
    const slot0930Start = localDateTimeToUtc("2026-05-18", "09:30", "Asia/Kolkata");
    const slot0930End = localDateTimeToUtc("2026-05-18", "10:00", "Asia/Kolkata");

    const slots = calculateCandidateSlots({
      timezone: "Asia/Kolkata",
      fromDate: "2026-05-18",
      toDate: "2026-05-18",
      now: new Date("2026-05-17T00:00:00Z"),
      scheduleRules: [{ weekday: 1, startTime: "09:00", endTime: "10:00", enabled: true }],
      exceptions: [],
      settings: { ...BASE_SETTINGS, capacityPerSlot: 2 },
      confirmedBookings: [
        { startAt: slot0900Start, endAt: slot0900End },
        { startAt: slot0900Start, endAt: slot0900End },
        { startAt: slot0930Start, endAt: slot0930End },
      ],
    });

    expect(slots).toHaveLength(1);
    expect(slots[0]).toMatchObject({
      localDate: "2026-05-18",
      localStartTime: "09:30",
      localEndTime: "10:00",
      remainingCapacity: 1,
      capacity: 2,
    });
  });
});
