import { jsonError, jsonOk } from "@/lib/http/response";
import { addOrganizationMember, listOrganizationMembers, OrganizationMemberError } from "@/lib/services/organization-service";
import { withApiTenantContext } from "@/lib/tenant/api";
import { parseJsonBody } from "@/lib/http/request";
import { addOrganizationMemberSchema } from "@/lib/validation/organization";

export async function GET() {
  const result = await withApiTenantContext("manageMembers", listOrganizationMembers);
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}

export async function POST(request: Request) {
  const parsed = addOrganizationMemberSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) return jsonError("Invalid member details.", 422, { issues: parsed.error.flatten() });

  try {
    const result = await withApiTenantContext("manageMembers", (tx, context) => addOrganizationMember(tx, context, { email: parsed.data.email, role: parsed.data.role }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value, { status: 201 });
  } catch (error) {
    if (error instanceof OrganizationMemberError) return jsonError(error.message, error.status);
    return jsonError("Unable to add organization member.", 500);
  }
}
