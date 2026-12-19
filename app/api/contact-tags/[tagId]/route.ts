import { withApiTenantContext } from "@/lib/tenant/api";
import { jsonError, jsonOk } from "@/lib/http/response";
import { deleteContactTag, updateContactTag } from "@/lib/services/contact-service";
import { contactTagUpdateSchema } from "@/lib/validation/contact";

type RouteContext = { params: Promise<{ tagId: string }> };

export async function PATCH(request: Request, route: RouteContext) {
  const parsed = contactTagUpdateSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter a valid tag update.", 422, { issues: parsed.error.flatten() });
  const { tagId } = await route.params;
  try {
    const result = await withApiTenantContext("manageContactTags", (tx, context) => updateContactTag(tx, context, tagId, parsed.data));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 409;
    return jsonError(error instanceof Error ? error.message : "Unable to update tag.", status);
  }
}

export async function DELETE(_request: Request, route: RouteContext) {
  const { tagId } = await route.params;
  try {
    const result = await withApiTenantContext("manageContactTags", (tx, context) => deleteContactTag(tx, context, tagId));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 404;
    return jsonError(error instanceof Error ? error.message : "Unable to delete tag.", status);
  }
}
