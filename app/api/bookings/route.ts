import { withApiTenantContext } from "@/lib/tenant/api";
import { jsonError, jsonOk } from "@/lib/http/response";
import { listBookingRequests } from "@/lib/services/dashboard-service";

export async function GET() {
  const result = await withApiTenantContext("viewLeads", (tx, context) => listBookingRequests(tx, context, 50));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}
