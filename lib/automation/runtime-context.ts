const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
type DayName = typeof dayNames[number];
const dayAliases: Record<string, DayName> = Object.fromEntries(dayNames.flatMap((day) => [[day.toLowerCase(), day], [day.slice(0, 3).toLowerCase(), day]])) as Record<string, DayName>;

type RuntimeClock = { timezone: string; localDateTime: string; localTime: string; dayOfWeek: DayName; localDate: string; minuteOfDay: number };
export function getBusinessClock(timezone: string | null | undefined, instant: Date): RuntimeClock | null {
  if (!timezone) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "long" }).formatToParts(instant);
    const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
    const year = value("year"); const month = value("month"); const day = value("day"); const hour = value("hour"); const minute = value("minute"); const weekday = value("weekday");
    if (!year || !month || !day || !hour || !minute || !weekday || !dayNames.includes(weekday as DayName)) return null;
    return { timezone, localDate: `${year}-${month}-${day}`, localTime: `${hour}:${minute}`, localDateTime: `${year}-${month}-${day} ${hour}:${minute}`, dayOfWeek: weekday as DayName, minuteOfDay: Number(hour) * 60 + Number(minute) };
  } catch { return null; }
}

function parseTime(value: string): number | null {
  const match = value.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (!match) return null;
  let hour = Number(match[1]); const minute = Number(match[2] ?? "0"); const meridiem = match[3]?.toLowerCase();
  if (minute > 59 || hour > (meridiem ? 12 : 23) || (meridiem && hour < 1)) return null;
  if (meridiem) hour = (hour % 12) + (meridiem === "pm" ? 12 : 0);
  return hour * 60 + minute;
}

/** Supports explicit weekday rows such as "Monday-Friday: 09:00-17:00". Unrecognized prose is UNKNOWN. */
export type HolidaySchedule = { date: Date | string; name?: string; isActive: boolean; recursAnnually: boolean; isClosedAllDay: boolean; openTime: string | null; closeTime: string | null };

export function isBusinessOpen(openingHours: string | null | undefined, clock: RuntimeClock | null, holidays: readonly HolidaySchedule[] = []): boolean | null {
  if (!clock) return null;
  const monthDay = clock.localDate.slice(5);
  const holiday = holidays.find((item) => {
    if (!item.isActive) return false;
    const day = (item.date instanceof Date ? item.date.toISOString().slice(0, 10) : item.date.slice(0, 10));
    return item.recursAnnually ? day.slice(5) === monthDay : day === clock.localDate;
  });
  if (holiday) {
    if (holiday.isClosedAllDay) return false;
    const from = holiday.openTime ? parseTime(holiday.openTime) : null;
    const to = holiday.closeTime ? parseTime(holiday.closeTime) : null;
    if (from === null || to === null || from === to) return null;
    if (to > from) return clock.minuteOfDay >= from && clock.minuteOfDay < to;
    return clock.minuteOfDay >= from || clock.minuteOfDay < to;
  }
  if (!openingHours || !clock) return null;
  const rows = openingHours.split(/[\n;]/).map((row) => row.trim()).filter(Boolean);
  const schedules = new Map<DayName, Array<[number, number]>>();
  for (const row of rows) {
    const match = row.match(/^([A-Za-z]{3,9})(?:\s*[-–]\s*([A-Za-z]{3,9}))?\s*:\s*(.+)$/);
    if (!match) return null;
    const startDay = dayAliases[match[1].toLowerCase()]; const endDay = dayAliases[(match[2] ?? match[1]).toLowerCase()];
    if (!startDay || !endDay) return null;
    const dayRange: DayName[] = []; let index = dayNames.indexOf(startDay);
    for (let count = 0; count < 7; count++) { const current = dayNames[index]; dayRange.push(current); if (current === endDay) break; index = (index + 1) % 7; }
    const hours = match[3].trim();
    let ranges: Array<[number, number]> = [];
    if (!/^closed$/i.test(hours)) {
      const timeMatches = [...hours.matchAll(/(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)\s*(?:-|–|to)\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/gi)];
      if (!timeMatches.length || timeMatches.map((item) => item[0]).join("").replace(/\s/g, "").length !== hours.replace(/\s/g, "").length) return null;
      ranges = timeMatches.map((item) => [parseTime(item[1]) ?? -1, parseTime(item[2]) ?? -1]);
      if (ranges.some(([from, to]) => from < 0 || to < 0 || from === to)) return null;
    }
    for (const day of dayRange) schedules.set(day, ranges);
  }
  if (dayNames.some((day) => !schedules.has(day))) return null;
  const current = schedules.get(clock.dayOfWeek)!;
  if (current.some(([from, to]) => to > from ? clock.minuteOfDay >= from && clock.minuteOfDay < to : clock.minuteOfDay >= from)) return true;
  const previousDay = dayNames[(dayNames.indexOf(clock.dayOfWeek) + 6) % 7];
  if (schedules.get(previousDay)?.some(([from, to]) => to < from && clock.minuteOfDay < to)) return true;
  return false;
}
