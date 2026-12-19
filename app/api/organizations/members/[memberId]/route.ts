import { jsonError, jsonOk } from "@/lib/http/response";
import {
  OrganizationMemberError,
  removeOrganizationMember,
  updateOrganizationMember,
} from "@/lib/services/organization-service";
import { withApiTenantContext } from "@/lib/tenant/api";
import { parseJsonBody } from "@/lib/http/request";
import { updateOrganizationMemberSchema } from "@/lib/validation/organization";

type RouteContext = { params: Promise<{ memberId: string }> };

export async function PATCH(request: Request, { params }: RouteContext) {
  const parsed = updateOrganizationMemberSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) return jsonError("Invalid member role.", 422, { issues: parsed.error.flatten() });

  try {
    const { memberId } = await params;
    const result = await withApiTenantContext("manageMembers", (tx, context) => updateOrganizationMember(tx, context, memberId, parsed.data.role));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    if (error instanceof OrganizationMemberError) return jsonError(error.message, error.status);
    return jsonError("Unable to update organization member.", 500);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const { memberId } = await params;
    const result = await withApiTenantContext("manageMembers", (tx, context) => removeOrganizationMember(tx, context, memberId));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk({ ok: true });
  } catch (error) {
    if (error instanceof OrganizationMemberError) return jsonError(error.message, error.status);
    return jsonError("Unable to remove organization member.", 500);
  }
}
