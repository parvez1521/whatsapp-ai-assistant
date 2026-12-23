import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { previewCampaignAudience } from "@/lib/campaigns/campaign-service";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const result = await withApiTenantContext("manageConversations", (tx, context) =>
    previewCampaignAudience(tx, context, {
      audience: query.get("audience") ?? "ALL_OPTED_IN",
      tagId: query.get("tagId"),
    }),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}
