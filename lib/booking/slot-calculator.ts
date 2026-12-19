export type ScheduleRuleInput = {
  weekday: number;
  startTime: string;
  endTime: string;
  enabled: boolean;
};

export type ScheduleExceptionInput = {
  date: string; // YYYY-MM-DD
  isClosed: boolean;
  startTime?: string | null;
  endTime?: string | null;
};

export type BookingSettingInput = {
  slotDurationMinutes: number;
  bufferMinutes: number;
  minNoticeMinutes: number;
  maxAdvanceDays: number;
  capacityPerSlot: number;
};

export type ConfirmedBookingInterval = {
  startAt: Date;
  endAt: Date;
};

export type CandidateSlot = {
  startAt: Date;
  endAt: Date;
  localDate: string;
  localStartTime: string;
  localEndTime: string;
  remainingCapacity: number;
  capacity: number;
};

export type CalculateCandidateSlotsInput = {
  timezone: string;
  fromDate: string;
  toDate: string;
  now: Date;
  scheduleRules: ScheduleRuleInput[];
  exceptions: ScheduleExceptionInput[];
  settings: BookingSettingInput;
  confirmedBookings: ConfirmedBookingInterval[];
};

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timezone: string): Intl.DateTimeFormat {
  let fmt = formatterCache.get(timezone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    formatterCache.set(timezone, fmt);
  }
  return fmt;
}

export function formatUtcDateParts(date: Date, timezone: string): {
  date: string;
  time: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
} {
  const parts = getFormatter(timezone).formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  const year = Number(map.year);
  const month = Number(map.month);
  const day = Number(map.day);
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);
  const second = Number(map.second);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${map.year}-${pad(month)}-${pad(day)}`,
    time: `${pad(hour)}:${pad(minute)}`,
    year,
    month,
    day,
    hour,
    minute,
    second,
  };
}

function parseDate(dateStr: string): { year: number; month: number; day: number } {
  const m = DATE_RE.exec(dateStr);
  if (!m) throw new Error(`Invalid local date: ${dateStr}`);
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

function parseTime(timeStr: string): { hour: number; minute: number } {
  const m = TIME_RE.exec(timeStr);
  if (!m) throw new Error(`Invalid local time: ${timeStr}`);
  return { hour: Number(m[1]), minute: Number(m[2]) };
}

export function localDateTimeToUtc(dateStr: string, timeStr: string, timezone: string): Date {
  const { year, month, day } = parseDate(dateStr);
  const { hour, minute } = parseTime(timeStr);
  const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0, 0);

  let guessMs = targetAsUtcMs;
  for (let i = 0; i < 3; i += 1) {
    const actual = formatUtcDateParts(new Date(guessMs), timezone);
    const actualAsUtcMs = Date.UTC(actual.year, actual.month - 1, actual.day, actual.hour, actual.minute, actual.second, 0);
    const diff = targetAsUtcMs - actualAsUtcMs;
    if (diff === 0) break;
    guessMs += diff;
  }
  return new Date(guessMs);
}

export function getWeekdayForLocalDate(dateStr: string): number {
  const { year, month, day } = parseDate(dateStr);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function addDaysToLocalDate(dateStr: string, days: number): string {
  const { year, month, day } = parseDate(dateStr);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function calculateCandidateSlots(input: CalculateCandidateSlotsInput): CandidateSlot[] {
  const { timezone, fromDate, toDate, now, scheduleRules, exceptions, settings, confirmedBookings } = input;
  if (fromDate > toDate) return [];

  const durationMs = settings.slotDurationMinutes * 60_000;
  const bufferMs = settings.bufferMinutes * 60_000;
  const stepMs = durationMs + bufferMs;
  if (durationMs <= 0 || stepMs <= 0 || settings.capacityPerSlot < 1) return [];

  const earliestStartMs = now.getTime() + settings.minNoticeMinutes * 60_000;
  const latestStartMs = now.getTime() + settings.maxAdvanceDays * 86_400_000;

  const rulesByWeekday = new Map<number, ScheduleRuleInput>();
  for (const rule of scheduleRules) {
    rulesByWeekday.set(rule.weekday, rule);
  }

  const exceptionsByDate = new Map<string, ScheduleExceptionInput>();
  for (const exc of exceptions) {
    exceptionsByDate.set(exc.date, exc);
  }

  const bookingIntervals = confirmedBookings.map((b) => ({
    startMs: b.startAt.getTime() - bufferMs,
    endMs: b.endAt.getTime() + bufferMs,
  }));

  const slots: CandidateSlot[] = [];
  let cursorDate = fromDate;

  while (cursorDate <= toDate) {
    const exception = exceptionsByDate.get(cursorDate);
    let windowStartTime: string | null = null;
    let windowEndTime: string | null = null;

    if (exception) {
      if (!exception.isClosed && exception.startTime && exception.endTime) {
        windowStartTime = exception.startTime;
        windowEndTime = exception.endTime;
      }
    } else {
      const weekday = getWeekdayForLocalDate(cursorDate);
      const rule = rulesByWeekday.get(weekday);
      if (rule && rule.enabled) {
        windowStartTime = rule.startTime;
        windowEndTime = rule.endTime;
      }
    }

    if (windowStartTime && windowEndTime && windowStartTime < windowEndTime) {
      const windowStartMs = localDateTimeToUtc(cursorDate, windowStartTime, timezone).getTime();
      const windowEndMs = localDateTimeToUtc(cursorDate, windowEndTime, timezone).getTime();

      for (let slotStartMs = windowStartMs; slotStartMs + durationMs <= windowEndMs; slotStartMs += stepMs) {
        const slotEndMs = slotStartMs + durationMs;
        if (slotStartMs < earliestStartMs || slotStartMs > latestStartMs) {
          continue;
        }

        let activeConflicts = 0;
        for (const booking of bookingIntervals) {
          if (slotStartMs < booking.endMs && slotEndMs > booking.startMs) {
            activeConflicts += 1;
          }
        }

        const remainingCapacity = settings.capacityPerSlot - activeConflicts;
        if (remainingCapacity <= 0) {
          continue;
        }

        const startAt = new Date(slotStartMs);
        const endAt = new Date(slotEndMs);
        const localStart = formatUtcDateParts(startAt, timezone);
        const localEnd = formatUtcDateParts(endAt, timezone);

        slots.push({
          startAt,
          endAt,
          localDate: localStart.date,
          localStartTime: localStart.time,
          localEndTime: localEnd.time,
          remainingCapacity,
          capacity: settings.capacityPerSlot,
        });
      }
    }

    cursorDate = addDaysToLocalDate(cursorDate, 1);
  }

  return slots;
}
