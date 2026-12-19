import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { activateWorkflowVersion, setWorkflowStatus, WorkflowServiceError } from "@/lib/automation/services/workflow-service";

const inputSchema = z.object({ version: z.number().int().positive().optional(), active: z.boolean().optional() }).strict();

export async function POST(request: Request, { params }: { params: Promise<{ workflowId: string }> }) {
  const { workflowId } = await params;
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success || (parsed.data.version === undefined && parsed.data.active !== false)) return jsonError("Choose a published version or deactivate the workflow.", 422);
  try {
    const result = await withApiTenantContext("manageAutomations", (tx, context) => parsed.data.active === false
      ? setWorkflowStatus(tx, context, workflowId, "DISABLED")
      : activateWorkflowVersion(tx, context, workflowId, parsed.data.version!));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    const status = error instanceof WorkflowServiceError && error.code === "NOT_FOUND" ? 404 : 422;
    return jsonError(error instanceof Error ? error.message : "Unable to update workflow status.", status);
  }
}
