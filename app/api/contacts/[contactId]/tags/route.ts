import { withApiTenantContext } from "@/lib/tenant/api";
import { jsonError, jsonOk } from "@/lib/http/response";
import { changeContactTag } from "@/lib/services/contact-service";
import { contactTagAssignmentSchema } from "@/lib/validation/contact";

type RouteContext = { params: Promise<{ contactId: string }> };

async function updateAssignment(request: Request, route: RouteContext, add: boolean) {
  const parsed = contactTagAssignmentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Provide a contact and tag.", 422, { issues: parsed.error.flatten() });
  const { contactId } = await route.params;
  try {
    const result = await withApiTenantContext("manageConversations", (tx, context) => changeContactTag(tx, context, { contactId, tagId: parsed.data.tagId, add }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    const status = typeof error === "object" && error !== null && "status" in error ? Number(error.status) : 422;
    return jsonError(error instanceof Error ? error.message : "Unable to change contact tags.", status);
  }
}

export async function POST(request: Request, route: RouteContext) { return updateAssignment(request, route, true); }
export async function DELETE(request: Request, route: RouteContext) { return updateAssignment(request, route, false); }
