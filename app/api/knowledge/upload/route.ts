import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { createKnowledgeDocument } from "@/lib/ai/services/knowledge-service";
import { extractPdfText } from "@/lib/ai/services/pdf-extractor";

export const runtime = "nodejs";
const MAX_TEXT_BYTES = 1_000_000;

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 5 * 1024 * 1024 + 100_000) return jsonError("Upload exceeds the 5 MiB file limit.", 413);
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return jsonError("Choose a PDF, Markdown, or TXT file.", 422);
  const name = file.name.toLowerCase();
  let sourceType: "PDF" | "MARKDOWN" | "TXT";
  let content: string;
  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    sourceType = "PDF";
    try { content = await extractPdfText(file); } catch (error) { return jsonError(error instanceof Error ? error.message : "Unable to process PDF.", 422); }
  } else if (name.endsWith(".md") || name.endsWith(".markdown") || file.type === "text/markdown") {
    sourceType = "MARKDOWN";
    if (file.size > MAX_TEXT_BYTES) return jsonError("Text file exceeds the 1 MiB upload limit.", 422);
    content = await file.text();
  } else if (name.endsWith(".txt") || file.type === "text/plain") {
    sourceType = "TXT";
    if (file.size > MAX_TEXT_BYTES) return jsonError("Text file exceeds the 1 MiB upload limit.", 422);
    content = await file.text();
  } else return jsonError("Only PDF, Markdown, and TXT files are supported.", 415);
  try {
    const result = await withApiTenantContext("manageKnowledge", (tx, context) => createKnowledgeDocument({ tx, context, title: String(form?.get("title") || file.name).slice(0, 160), sourceName: file.name.slice(0, 240), sourceType, content }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value, { status: 201 });
  } catch (error) { return jsonError(error instanceof Error ? error.message : "Unable to save uploaded content.", 422); }
}
