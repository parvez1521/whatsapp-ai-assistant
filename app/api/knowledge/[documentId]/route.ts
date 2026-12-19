import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { deleteKnowledgeDocument, replaceKnowledgeDocument } from "@/lib/ai/services/knowledge-service";
import { knowledgePatchSchema } from "@/lib/validation/knowledge";

export async function PATCH(request: Request, { params }: { params: Promise<{ documentId: string }> }) {
  const { documentId } = await params;
  const parsed = knowledgePatchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid knowledge update.", 422, { issues: parsed.error.flatten() });
  try {
    const result = await withApiTenantContext("manageKnowledge", (tx, context) => replaceKnowledgeDocument({ tx, context, documentId, data: parsed.data }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  }
  catch (error) { return jsonError(error instanceof Error ? error.message : "Unable to update knowledge entry.", 404); }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ documentId: string }> }) {
  try {
    const { documentId } = await params;
    const result = await withApiTenantContext("manageKnowledge", (tx, context) => deleteKnowledgeDocument(tx, context, documentId));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk({ ok: true });
  }
  catch (error) { return jsonError(error instanceof Error ? error.message : "Unable to delete knowledge entry.", 404); }
}
