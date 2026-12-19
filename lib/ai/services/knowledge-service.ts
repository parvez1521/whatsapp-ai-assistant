import { KnowledgeDocumentStatus } from "@/generated/prisma/client";
import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantContext } from "@/lib/database/tenant-authorization";

const MAX_CONTENT = 100_000;
const CHUNK_SIZE = 1_500;
const OVERLAP = 160;

export function chunkKnowledgeText(text: string, chunkSize = CHUNK_SIZE, overlap = OVERLAP) {
  const normalized = text.replace(/\r\n?/g, "\n").replace(/[\t ]+/g, " ").trim();
  if (!normalized) return [];
  const sentences = normalized.split(/(?<=[.!?।])\s+|\n{2,}/u).map((part) => part.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = "";
  for (const sentence of sentences) {
    if (sentence.length > chunkSize) {
      if (current) { chunks.push(current); current = ""; }
      let offset = 0;
      while (offset < sentence.length) {
        const end = Math.min(sentence.length, offset + chunkSize);
        chunks.push(sentence.slice(offset, end).trim());
        if (end === sentence.length) break;
        offset = Math.max(offset + 1, end - overlap);
      }
      continue;
    }
    if (current && current.length + sentence.length + 1 > chunkSize) {
      chunks.push(current);
      const tail = current.slice(-overlap);
      current = `${tail} ${sentence}`.trim();
    } else current = current ? `${current} ${sentence}` : sentence;
  }
  if (current) chunks.push(current);
  return chunks;
}

export async function createKnowledgeDocument(input: {
  tx: DatabaseTransaction; context: TenantContext; title: string; category?: string | null; sourceType: "TEXT" | "BUSINESS_INFO" | "SERVICE" | "PRODUCT" | "PRICING" | "POLICY" | "HOURS" | "PDF" | "MARKDOWN" | "TXT"; sourceName?: string | null; content: string; enabled?: boolean;
}) {
  if (input.content.trim().length > MAX_CONTENT) throw new Error("Knowledge content exceeds 100,000 characters.");
  const chunks = chunkKnowledgeText(input.content);
  if (!chunks.length) throw new Error("Knowledge content is empty.");
  const document = await input.tx.knowledgeDocument.create({ data: {
      businessId: input.context.businessId, title: input.title, category: input.category ?? null,
      sourceType: input.sourceType, sourceName: input.sourceName ?? null,
      content: input.content.trim(), status: KnowledgeDocumentStatus.READY, enabled: input.enabled ?? true,
    } });
  await input.tx.knowledgeChunk.createMany({ data: chunks.map((content, chunkIndex) => ({ businessId: input.context.businessId, documentId: document.id, chunkIndex, content })) });
  return document;
}

export async function replaceKnowledgeDocument(input: { tx: DatabaseTransaction; context: TenantContext; documentId: string; data: { title?: string; category?: string | null; content?: string; enabled?: boolean } }) {
    const existing = await input.tx.knowledgeDocument.findFirst({ where: { id: input.documentId, businessId: input.context.businessId } });
    if (!existing) throw new Error("Knowledge document not found.");
    if (input.data.content !== undefined) {
      const content = input.data.content.trim();
      if (!content || content.length > MAX_CONTENT) throw new Error("Content must be between 1 and 100,000 characters.");
      await input.tx.knowledgeChunk.deleteMany({ where: { documentId: existing.id, businessId: input.context.businessId } });
      await input.tx.knowledgeChunk.createMany({ data: chunkKnowledgeText(content).map((chunk, chunkIndex) => ({ businessId: input.context.businessId, documentId: existing.id, chunkIndex, content: chunk })) });
    }
    return input.tx.knowledgeDocument.update({ where: { id: existing.id }, data: { ...input.data, status: KnowledgeDocumentStatus.READY, processingError: null } });
}

export async function deleteKnowledgeDocument(tx: DatabaseTransaction, context: TenantContext, documentId: string) {
  const result = await tx.knowledgeDocument.deleteMany({ where: { id: documentId, businessId: context.businessId } });
  if (!result.count) throw new Error("Knowledge document not found.");
}
