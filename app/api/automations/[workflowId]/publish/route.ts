import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { publishWorkflow, WorkflowServiceError } from "@/lib/automation/services/workflow-service";

export async function POST(_request: Request, { params }: { params: Promise<{ workflowId: string }> }) {
  const { workflowId } = await params;
  try {
    const result = await withApiTenantContext("manageAutomations", (tx, context) => publishWorkflow(tx, context, workflowId));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value, { status: 201 });
  } catch (error) {
    const status = error instanceof WorkflowServiceError && error.code === "NOT_FOUND" ? 404 : 422;
    return jsonError(error instanceof Error ? error.message : "Unable to publish workflow.", status);
  }
}
