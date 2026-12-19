import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { createKnowledgeDocument } from "@/lib/ai/services/knowledge-service";
import { knowledgeSchema } from "@/lib/validation/knowledge";

export async function GET() {
  const result = await withApiTenantContext("manageKnowledge", (tx, context) => tx.knowledgeDocument.findMany({ where: { businessId: context.businessId }, orderBy: { updatedAt: "desc" }, select: { id: true, title: true, category: true, sourceType: true, sourceName: true, status: true, enabled: true, content: true, processingError: true, createdAt: true, updatedAt: true } }));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value.map((document) => ({ ...document, content: document.content.slice(0, 500) })));
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = knowledgeSchema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid knowledge entry.", 422, { issues: parsed.error.flatten() });
  try {
    const result = await withApiTenantContext("manageKnowledge", (tx, context) => createKnowledgeDocument({ ...parsed.data, tx, context }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value, { status: 201 });
  } catch (error) { return jsonError(error instanceof Error ? error.message : "Unable to create knowledge entry.", 422); }
}
