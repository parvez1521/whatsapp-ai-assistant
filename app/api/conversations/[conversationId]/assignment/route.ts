import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { parseJsonBody } from "@/lib/http/request";
import { assignConversationSchema } from "@/lib/validation/conversation";
import { assignConversation, ConversationAccessError } from "@/lib/services/conversation-service";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  const parsed = assignConversationSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) return jsonError("Invalid conversation assignment.", 422, { issues: parsed.error.flatten() });

  const { conversationId } = await params;
  try {
    const result = await withApiTenantContext("assignConversations", (tx, context) => assignConversation(tx, context, conversationId, parsed.data.assignedToUserId));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    if (error instanceof ConversationAccessError) return jsonError(error.message, error.status);
    throw error;
  }
}
