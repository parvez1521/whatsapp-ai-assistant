import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { updateLeadStatus } from "@/lib/services/crm-service";
import { withApiTenantContext } from "@/lib/tenant/api";
import { updateLeadSchema } from "@/lib/validation/crm";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ leadId: string }> },
) {
  const body = await parseJsonBody(request);
  const parsed = updateLeadSchema.safeParse(body);

  if (!parsed.success) {
    return jsonError("Invalid lead payload.", 422, {
      issues: parsed.error.flatten(),
    });
  }

  const { leadId } = await params;

  try {
    const result = await withApiTenantContext("viewLeads", (tx, context) => updateLeadStatus({
      tx,
      context,
      leadId,
      notes: parsed.data.notes,
      status: parsed.data.status,
    }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to update lead.", 404);
  }
}
