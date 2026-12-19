import { withApiTenantContext } from "@/lib/tenant/api";
import { jsonError, jsonOk } from "@/lib/http/response";
import { createContactTag, listContactTags } from "@/lib/services/contact-service";
import { contactTagSchema } from "@/lib/validation/contact";

export async function GET() {
  const result = await withApiTenantContext("manageConversations", listContactTags);
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk({ tags: result.value });
}

export async function POST(request: Request) {
  const parsed = contactTagSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter a valid tag name and color.", 422, { issues: parsed.error.flatten() });
  try {
    const result = await withApiTenantContext("manageContactTags", (tx, context) => createContactTag(tx, context, parsed.data));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value, { status: 201 });
  } catch (error) {
    return jsonError("A tag with this name may already exist.", 409);
  }
}
