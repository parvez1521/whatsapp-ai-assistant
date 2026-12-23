/** Pure broadcast logic: param mapping, opt-in filtering, report counts, quality guard. */

export type AudienceContact = { id: string; name: string | null; phone: string };

/** Resolve template body params. Mapping entries may use {name}, {phone}, {business} or fixed text. */
export function resolveParamMapping(
  mapping: string[],
  contact: { name: string | null; phone: string },
  businessName: string,
): string[] {
  return mapping.map((entry) =>
    entry
      .replace(/\{name\}/g, contact.name?.trim() || "Customer")
      .replace(/\{phone\}/g, contact.phone)
      .replace(/\{business\}/g, businessName)
      .trim() || "Customer",
  );
}

/** Only opted-in contacts may receive a broadcast; opted-out/no-record are skipped with a reason. */
export function filterOptedInAudience(
  contacts: AudienceContact[],
  optIns: Map<string, { optedOut: boolean }>,
): { eligible: AudienceContact[]; skipped: Array<{ contact: AudienceContact; reason: string }> } {
  const eligible: AudienceContact[] = [];
  const skipped: Array<{ contact: AudienceContact; reason: string }> = [];
  const seen = new Set<string>();
  for (const contact of contacts) {
    if (seen.has(contact.phone)) {
      skipped.push({ contact, reason: "duplicate_phone" });
      continue;
    }
    seen.add(contact.phone);
    const record = optIns.get(contact.phone);
    if (!record) skipped.push({ contact, reason: "no_opt_in" });
    else if (record.optedOut) skipped.push({ contact, reason: "opted_out" });
    else eligible.push(contact);
  }
  return { eligible, skipped };
}

export type CampaignCounts = {
  total: number; queued: number; sent: number; delivered: number; read: number;
  failed: number; skipped: number; cancelled: number; replies: number;
};

/** Delivery status comes from the linked message; recipient row is the fallback. */
export function summarizeCampaign(
  recipients: Array<{ status: string; messageStatus?: string | null }>,
  replies = 0,
): CampaignCounts {
  const counts: CampaignCounts = { total: recipients.length, queued: 0, sent: 0, delivered: 0, read: 0, failed: 0, skipped: 0, cancelled: 0, replies };
  for (const recipient of recipients) {
    const status = (recipient.messageStatus ?? recipient.status).toUpperCase();
    if (status === "READ") { counts.read += 1; counts.delivered += 1; counts.sent += 1; }
    else if (status === "DELIVERED") { counts.delivered += 1; counts.sent += 1; }
    else if (status === "SENT") counts.sent += 1;
    else if (status === "FAILED" || status === "AMBIGUOUS") counts.failed += 1;
    else if (status === "SKIPPED") counts.skipped += 1;
    else if (status === "CANCELLED") counts.cancelled += 1;
    else counts.queued += 1;
  }
  return counts;
}

/** Quality guard: auto-pause when failures spike, to protect the number rating. */
export function shouldAutoPause(counts: Pick<CampaignCounts, "sent" | "failed">): boolean {
  const attempted = counts.sent + counts.failed;
  return attempted >= 20 && counts.failed / attempted > 0.3;
}

/** Stagger send times to respect a per-minute rate limit. */
export function staggeredSendAt(startAt: Date, index: number, perMinute = 20): Date {
  const gapMs = Math.ceil(60_000 / Math.max(1, perMinute));
  return new Date(startAt.getTime() + index * gapMs);
}

export function campaignIdempotencyKey(campaignId: string, phone: string): string {
  return `broadcast:${campaignId}:${phone}`;
}
