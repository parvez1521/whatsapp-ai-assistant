import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { getAIUsageSummary, isAIUsageAdmin } from "@/lib/ai/services/usage-service";

export async function GET() {
  const result = await withApiTenantContext("viewAnalytics", (tx, context) => getAIUsageSummary(tx, context, { includeAllOrganizations: isAIUsageAdmin(context.userId) }));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}
