import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { getWorkflow, updateWorkflow, WorkflowServiceError } from "@/lib/automation/services/workflow-service";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  priority: z.number().int().min(0).max(10_000).optional(),
  definition: z.unknown().optional(),
}).strict();

export async function GET(_request: Request, { params }: { params: Promise<{ workflowId: string }> }) {
  const { workflowId } = await params;
  const result = await withApiTenantContext("manageAutomations", (tx, context) => getWorkflow(tx, context, workflowId));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  if (!result.value) return jsonError("Workflow not found.", 404);
  return jsonOk(result.value);
}

export async function PATCH(request: Request, { params }: { params: Promise<{ workflowId: string }> }) {
  const { workflowId } = await params;
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid workflow changes.", 422, { issues: parsed.error.flatten() });
  try {
    const result = await withApiTenantContext("manageAutomations", (tx, context) => updateWorkflow(tx, context, workflowId, parsed.data));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    if (!result.value) return jsonError("Workflow not found.", 404);
    return jsonOk(result.value);
  } catch (error) {
    const status = error instanceof WorkflowServiceError && error.code === "NOT_FOUND" ? 404 : 422;
    return jsonError(error instanceof Error ? error.message : "Unable to save workflow.", status);
  }
}
