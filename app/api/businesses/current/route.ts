import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { updateBusinessProfile, getBusinessWorkspace } from "@/lib/services/business-service";
import { withApiTenantContext } from "@/lib/tenant/api";
import { businessProfileSchema } from "@/lib/validation/business";

export async function GET() {
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) => getBusinessWorkspace(tx, context));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}

export async function PUT(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = businessProfileSchema.safeParse(body);

  if (!parsed.success) {
    return jsonError("Invalid business profile.", 422, {
      issues: parsed.error.flatten(),
    });
  }

  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) => updateBusinessProfile({ tx, context, input: parsed.data }));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}
