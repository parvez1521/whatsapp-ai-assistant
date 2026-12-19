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

function overlapScore(query: string, text: string) {
  const terms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter((term) => term.length > 1);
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
  const terms = [...new Set(normalized.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter((term) => term.length > 1);
  const orQuery = terms.length ? terms.join(" or ") : normalized;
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
