import { withApiTenantContext } from "@/lib/tenant/api";
import { jsonError, jsonOk } from "@/lib/http/response";
import { listConversations } from "@/lib/services/dashboard-service";

export async function GET(request: Request) {
  const tagId = new URL(request.url).searchParams.get("tagId") ?? undefined;
  const result = await withApiTenantContext("manageConversations", (tx, context) => listConversations(tx, context, 50, context.role === "AGENT" ? context.userId : undefined, tagId));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}
