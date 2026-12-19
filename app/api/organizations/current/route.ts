import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { parseJsonBody } from "@/lib/http/request";
import { organizationProfileSchema } from "@/lib/validation/organization";
import { updateOrganizationName } from "@/lib/services/organization-service";

export async function GET() {
  const result = await withApiTenantContext(undefined, (tx, context) => tx.organization.findUnique({ where: { id: context.organizationId }, select: { id: true, name: true } }));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  return jsonOk(result.kind === "ok" ? result.value : null);
}

export async function PUT(request: Request) {
  const parsed = organizationProfileSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) return jsonError("Invalid organization name.", 422, { issues: parsed.error.flatten() });

  const result = await withApiTenantContext("manageOrganization", (tx, context) => updateOrganizationName(tx, context, parsed.data.name));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}
