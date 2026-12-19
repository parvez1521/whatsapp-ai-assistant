import { withApiTenantContext } from "@/lib/tenant/api";
import { jsonError, jsonOk } from "@/lib/http/response";
import { getDashboardSummary } from "@/lib/services/dashboard-service";

export async function GET() {
  const result = await withApiTenantContext("viewAnalytics", getDashboardSummary);
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}
