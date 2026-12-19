import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/http/response";
import { parseJsonBody } from "@/lib/http/request";
import { withApiTenantContext } from "@/lib/tenant/api";
import { ConversationAccessError, createConversationNote } from "@/lib/services/conversation-service";

const noteSchema = z.object({
  clientRequestId: z.string().trim().min(8).max(80),
  content: z.string().trim().min(1).max(2000),
}).strict();

export async function POST(request: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  const parsed = noteSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) return jsonError("Enter an internal note up to 2,000 characters.", 422, { issues: parsed.error.flatten() });
  const { conversationId } = await params;
  try {
    const result = await withApiTenantContext("manageConversations", (tx, context) => createConversationNote(tx, {
      businessId: context.businessId, conversationId, content: parsed.data.content,
      idempotencyKey: `user-note:${context.businessId}:${context.userId}:${parsed.data.clientRequestId}`,
      source: "USER", authorUserId: context.userId,
      ...(context.role === "AGENT" ? { assignedToUserId: context.userId } : {}),
    }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk({ note: { id: result.value.note.id, content: result.value.note.content, createdAt: result.value.note.createdAt, duplicate: result.value.duplicate } }, { status: result.value.duplicate ? 200 : 201 });
  } catch (error) {
    if (error instanceof ConversationAccessError) return jsonError(error.message, error.status);
    return jsonError("Could not save this internal note.", 422);
  }
}
