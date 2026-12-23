import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { createChannelTemplate, createTemplateSchema } from "@/lib/whatsapp/template-create-service";

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = createTemplateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid template payload.", 422, { issues: parsed.error.flatten() });
  }
  const result = await withApiTenantContext("manageWhatsApp", (tx, context) =>
    createChannelTemplate(tx, context, parsed.data),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  if (!result.value.ok) return jsonError(result.value.error, 422, result.value);
  return jsonOk(result.value);
}
