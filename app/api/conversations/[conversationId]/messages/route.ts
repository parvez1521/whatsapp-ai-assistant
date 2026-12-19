import { Prisma } from "@/generated/prisma/client";
import { getServerSession } from "next-auth";

import { jsonError, jsonOk } from "@/lib/http/response";
import { parseJsonBody } from "@/lib/http/request";
import { authOptions } from "@/lib/auth/config";
import { withApiTenantContext } from "@/lib/tenant/api";
import { ConversationAccessError, createManualReply } from "@/lib/services/conversation-service";
import { manualWhatsAppReplySchema } from "@/lib/validation/message";
import { checkRateLimit } from "@/lib/rate-limit";
import { env } from "@/lib/env";

export async function POST(request: Request, { params }: { params: Promise<{ conversationId: string }> }) {
  const authSession = await getServerSession(authOptions);
  if (!authSession?.user?.id || !authSession.user.organizationId) return jsonError("Unauthorized.", 401);
  const workspaceLimit = await checkRateLimit({ key: `organization:manual-replies:${authSession.user.organizationId}`, max: env.RATE_LIMIT_MAX_ORGANIZATION_ACTIONS, windowMs: env.RATE_LIMIT_WINDOW_MS });
  if (!workspaceLimit.success) return jsonError("Workspace reply rate limit reached.", 429);

  const parsed = manualWhatsAppReplySchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) return jsonError("Enter a valid reply.", 422, { issues: parsed.error.flatten() });
  const { conversationId } = await params;
  const { clientRequestId, content } = parsed.data;
  try {
    const result = await withApiTenantContext("manageConversations", (tx, context) => createManualReply(tx, context, { conversationId, clientRequestId, content }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    if (error instanceof ConversationAccessError) return jsonError(error.message, error.status);
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return jsonError("Request ID is unavailable.", 409);
    throw error;
  }
}
