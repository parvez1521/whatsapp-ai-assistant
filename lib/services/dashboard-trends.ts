/** Pure helpers for dashboard trend charts. Unit-tested. */

export type TrendPoint = { date: string; conversations: number; leads: number; bookings: number };

export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Bucket createdAt timestamps into a fixed-length daily series ending today (UTC). */
export function bucketDailySeries(
  input: { conversations: Date[]; leads: Date[]; bookings: Date[] },
  days: number,
  now = new Date(),
): TrendPoint[] {
  const points: TrendPoint[] = [];
  const byDay = new Map<string, TrendPoint>();
  for (let i = days - 1; i >= 0; i -= 1) {
    const date = dayKey(new Date(now.getTime() - i * 86_400_000));
    const point = { date, conversations: 0, leads: 0, bookings: 0 };
    points.push(point);
    byDay.set(date, point);
  }
  const add = (dates: Date[], field: "conversations" | "leads" | "bookings") => {
    for (const date of dates) {
      const point = byDay.get(dayKey(date));
      if (point) point[field] += 1;
    }
  };
  add(input.conversations, "conversations");
  add(input.leads, "leads");
  add(input.bookings, "bookings");
  return points;
}

/**
 * AI-resolved %: conversations the assistant handled without a human handover,
 * out of all conversations that received an assistant reply.
 */
export function aiResolvedPercent(input: { aiReplied: number; handedOver: number }): number | null {
  if (input.aiReplied <= 0) return null;
  const resolved = Math.max(0, input.aiReplied - input.handedOver);
  return Math.round((resolved / input.aiReplied) * 100);
}
