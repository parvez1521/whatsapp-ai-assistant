import { withApiTenantContext } from "@/lib/tenant/api";
import { jsonError, jsonOk } from "@/lib/http/response";
import { listContacts } from "@/lib/services/contact-service";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const result = await withApiTenantContext("manageConversations", (tx, context) => listContacts(tx, context, {
    search: query.get("q") ?? undefined,
    tagId: query.get("tagId") ?? undefined,
  }));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk({ contacts: result.value });
}
