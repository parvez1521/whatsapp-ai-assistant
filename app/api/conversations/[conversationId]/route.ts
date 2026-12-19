import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { parseJsonBody } from "@/lib/http/request";
import { updateConversationStatusSchema } from "@/lib/validation/conversation";
import { ConversationAccessError, getConversationDetails, updateConversationState } from "@/lib/services/conversation-service";

export async function GET(_request: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  const { conversationId } = await params;
  const result = await withApiTenantContext(undefined, async (tx, context) => {
    const conversation = await getConversationDetails(tx, context, conversationId);
    if (!conversation) return { notFound: true as const };
    return { notFound: false as const, conversation };
  });
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return result.value.notFound ? jsonError("Conversation not found.", 404) : jsonOk(result.value.conversation);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ conversationId: string }> },
) {
  const parsed = updateConversationStatusSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) return jsonError("Invalid conversation status.", 422, { issues: parsed.error.flatten() });

  const { conversationId } = await params;
  try {
    const result = await withApiTenantContext("manageConversations", async (tx, context) => updateConversationState(tx, context, { conversationId, ...parsed.data }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    if (error instanceof ConversationAccessError) return jsonError(error.message, error.status);
    throw error;
  }
}
