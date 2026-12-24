import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantBusinessScope } from "@/lib/database/tenant-authorization";

export type KnowledgeSource = {
  id: string;
  title: string;
  content: string;
  sourceType: string;
  category: string | null;
  score: number;
};

type RawSearchRow = {
  id: string;
  title: string;
  content: string;
  sourceType: string;
  category: string | null;
  rank: number;
};

// Devanagari customer words rarely match Roman/Hinglish business facts, so
// common terms expand to their Roman equivalents for retrieval only.
const devanagariExpansions: Record<string, string[]> = {
  "क्लास": ["class"], "कक्षा": ["class"], "फीस": ["fees", "fee"], "कीमत": ["price", "fees"],
  "दाम": ["price"], "कितना": ["kitna", "price"], "कितनी": ["kitni", "price"], "कितने": ["kitne", "price"],
  "महीने": ["mahine", "month", "monthly"], "महीना": ["mahina", "month"], "दिन": ["din", "day"],
  "रविवार": ["sunday"], "सोमवार": ["monday"], "मंगलवार": ["tuesday"], "बुधवार": ["wednesday"],
  "गुरुवार": ["thursday"], "शुक्रवार": ["friday"], "शनिवार": ["saturday"], "समय": ["time", "timing"],
  "बजे": ["baje"], "घर": ["home", "ghar"], "ट्यूशन": ["tuition"], "डेमो": ["demo"],
  "शिक्षक": ["tutor", "teacher"], "महिला": ["female", "mahila"], "ऑनलाइन": ["online"],
  "बंद": ["band", "closed"], "खुला": ["khula", "open"], "छूट": ["discount", "chhoot"],
  "डिस्काउंट": ["discount"], "पता": ["address"], "सेवा": ["service"], "बुकिंग": ["booking"],
  "अपॉइंटमेंट": ["appointment"], "भुगतान": ["payment"], "पैसा": ["paisa", "payment"],
  "वापस": ["wapas", "refund"], "रद्द": ["cancel"], "गारंटी": ["guarantee"],
};

export function expandedQueryTerms(query: string): string[] {
  const raw = [...new Set(query.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])].filter((term) => term.length > 1);
  const terms = new Set<string>();
  for (const term of raw) {
    terms.add(term);
    for (const extra of devanagariExpansions[term] ?? []) terms.add(extra);
  }
  return [...terms];
}

function overlapScore(query: string, text: string) {
  const terms = expandedQueryTerms(query);
  if (!terms.length) return 0;
  const haystack = text.toLowerCase();
  return terms.filter((term) => haystack.includes(term)).length / terms.length;
}

function combineRank(rows: RawSearchRow[], query: string): KnowledgeSource[] {
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    content: row.content,
    sourceType: row.sourceType,
    category: row.category,
    score: Math.min(1, overlapScore(query, `${row.title} ${row.content}`) * 0.75 + Number(row.rank || 0)),
  })).filter((item) => item.score >= 0.15).sort((a, b) => b.score - a.score);
}

export async function searchBusinessKnowledge(tx: DatabaseTransaction, context: TenantBusinessScope, query: string, limit = 5): Promise<KnowledgeSource[]> {
  const normalized = query.trim().slice(0, 3000);
  if (!normalized) return [];
  const terms = [...new Set(normalized.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])].filter((term) => term.length > 1);
  const expanded = expandedQueryTerms(normalized);
  const orQuery = expanded.length ? expanded.join(" or ") : normalized;
  const [chunks, faqs] = await Promise.all([
    tx.$queryRaw<RawSearchRow[]>`
      SELECT kc."id", kd."title", kc."content", kd."sourceType"::text AS "sourceType", kd."category",
        ts_rank_cd(to_tsvector('simple', kc."content"), websearch_to_tsquery('simple', ${orQuery})) AS "rank"
      FROM "KnowledgeChunk" kc
      JOIN "KnowledgeDocument" kd ON kd."id" = kc."documentId" AND kd."businessId" = kc."businessId"
      WHERE kc."businessId" = ${context.businessId} AND kd."businessId" = ${context.businessId} AND kd."enabled" = TRUE AND kd."status" = 'READY'
        AND to_tsvector('simple', kc."content") @@ websearch_to_tsquery('simple', ${orQuery})
      ORDER BY "rank" DESC
      LIMIT 20
    `,
    tx.$queryRaw<RawSearchRow[]>`
      SELECT f."id", 'FAQ' AS "title", f."answer" AS "content", 'FAQ' AS "sourceType", NULL::text AS "category",
        ts_rank_cd(to_tsvector('simple', f."question" || ' ' || f."answer"), websearch_to_tsquery('simple', ${orQuery})) AS "rank"
      FROM "FAQ" f
      WHERE f."businessId" = ${context.businessId} AND f."isActive" = TRUE
        AND to_tsvector('simple', f."question" || ' ' || f."answer") @@ websearch_to_tsquery('simple', ${orQuery})
      ORDER BY "rank" DESC
      LIMIT 20
    `,
  ]);
  return combineRank([...chunks, ...faqs], normalized).slice(0, Math.max(1, Math.min(limit, 8)));
}

export function scoreKnowledgeOverlap(query: string, text: string) {
  return overlapScore(query, text);
}
