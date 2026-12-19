import { z } from "zod";
import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { listBusinessNotifications, markBusinessNotificationsRead } from "@/lib/services/notification-service";

const updateSchema = z.object({ ids: z.array(z.string().min(1).max(64)).max(100).optional(), all: z.boolean().optional() }).strict();

export async function GET() {
  const result = await withApiTenantContext("manageConversations", (tx, context) => listBusinessNotifications(tx, context));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}

export async function PATCH(request: Request) {
  const parsed = updateSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success || (!parsed.data.all && !parsed.data.ids?.length)) return jsonError("Choose notifications to mark as read.", 422);
  const result = await withApiTenantContext("manageConversations", (tx, context) => markBusinessNotificationsRead(tx, context, parsed.data));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}
