import { describe, expect, it } from "vitest";
import { detectLanguageWithConfidence } from "@/lib/ai/services/intent-detector";
import { getBusinessClock, isBusinessOpen } from "@/lib/automation/runtime-context";

describe("workflow runtime context", () => {
  it("uses the configured timezone and handles daylight saving offsets", () => {
    const winter = getBusinessClock("America/New_York", new Date("2026-01-05T14:30:00Z"));
    const summer = getBusinessClock("America/New_York", new Date("2026-07-06T13:30:00Z"));
    expect(winter?.localTime).toBe("09:30");
    expect(summer?.localTime).toBe("09:30");
    expect(winter?.dayOfWeek).toBe("Monday");
    expect(getBusinessClock("Not/A-Timezone", new Date()) ).toBeNull();
  });

  it("evaluates closed days, regular hours and overnight ranges deterministically", () => {
    const monday = getBusinessClock("UTC", new Date("2026-01-05T10:00:00Z"));
    const sundayNight = getBusinessClock("UTC", new Date("2026-01-04T23:00:00Z"));
    const mondayEarly = getBusinessClock("UTC", new Date("2026-01-05T01:00:00Z"));
    const regular = "Sunday: Closed\nMonday-Friday: 09:00-17:00\nSaturday: Closed";
    expect(isBusinessOpen(regular, monday)).toBe(true);
    expect(isBusinessOpen(regular, sundayNight)).toBe(false);
    const overnight = "Sunday: 22:00-02:00\nMonday: Closed\nTuesday: Closed\nWednesday: Closed\nThursday: Closed\nFriday: Closed\nSaturday: Closed";
    expect(isBusinessOpen(overnight, sundayNight)).toBe(true);
    expect(isBusinessOpen(overnight, mondayEarly)).toBe(true);
    expect(isBusinessOpen("Open daily, 9 to 5", monday)).toBeNull();
    expect(isBusinessOpen(regular, null)).toBeNull();
  });

  it("applies annual, full-day and custom-time holiday overrides in local dates", () => {
    const monday = getBusinessClock("America/New_York", new Date("2026-07-06T16:00:00Z"));
    const mondayLate = getBusinessClock("America/New_York", new Date("2026-07-06T21:00:00Z"));
    const baseline = "Sunday: Closed\nMonday-Friday: 09:00-17:00\nSaturday: Closed";
    const annual = [{ date: "2020-07-06", isActive: true, recursAnnually: true, isClosedAllDay: true, openTime: null, closeTime: null }];
    expect(isBusinessOpen(baseline, monday, annual)).toBe(false);
    const partial = [{ date: "2026-07-06", isActive: true, recursAnnually: false, isClosedAllDay: false, openTime: "12:00", closeTime: "16:00" }];
    expect(isBusinessOpen(baseline, monday, partial)).toBe(true);
    expect(isBusinessOpen(baseline, mondayLate, partial)).toBe(false);
    const inactive = annual.map((holiday) => ({ ...holiday, isActive: false }));
    expect(isBusinessOpen(baseline, monday, inactive)).toBe(true);
  });

  it("returns conservative language confidence and unknown for uncertain text", () => {
    expect(detectLanguageWithConfidence("नमस्ते").language).toBe("hi");
    expect(detectLanguageWithConfidence("aap kaise hain").language).toBe("hinglish");
    expect(detectLanguageWithConfidence("hello there").confidence).toBeLessThan(0.75);
    expect(detectLanguageWithConfidence("12345").language).toBeNull();
  });
});
