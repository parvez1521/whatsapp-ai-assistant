import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { listExecutions } from "@/lib/automation/services/workflow-service";

export async function GET() {
  const result = await withApiTenantContext("manageAutomations", (tx, context) => listExecutions(tx, context));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk({ executions: result.value });
}
