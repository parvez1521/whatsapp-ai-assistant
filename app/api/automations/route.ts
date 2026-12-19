import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { createWorkflow, listWorkflows } from "@/lib/automation/services/workflow-service";
import { createTemplateDefinition, workflowTemplates } from "@/lib/automation/workflow-templates";

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(1000).optional(),
  priority: z.number().int().min(0).max(10_000).optional(),
  template: z.enum(workflowTemplates.map((item) => item.id) as [string, ...string[]]).optional(),
  definition: z.unknown().optional(),
}).strict();

export async function GET() {
  const result = await withApiTenantContext("manageAutomations", (tx, context) => listWorkflows(tx, context));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk({ workflows: result.value, templates: workflowTemplates });
}

export async function POST(request: Request) {
  const parsed = createSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter a workflow name and supported template.", 422, { issues: parsed.error.flatten() });
  const definition = parsed.data.definition ?? (parsed.data.template ? createTemplateDefinition(parsed.data.template as (typeof workflowTemplates)[number]["id"]) : undefined);
  if (!definition) return jsonError("Choose a starter workflow.", 422);
  try {
    const result = await withApiTenantContext("manageAutomations", (tx, context) => createWorkflow(tx, context, { ...parsed.data, definition }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value, { status: 201 });
  } catch (error) { return jsonError(error instanceof Error ? error.message : "Unable to create workflow.", 422); }
}
