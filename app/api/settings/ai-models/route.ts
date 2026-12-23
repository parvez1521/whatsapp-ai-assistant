import { jsonError, jsonOk } from "@/lib/http/response";
import { parseJsonBody } from "@/lib/http/request";
import { withApiTenantContext } from "@/lib/tenant/api";
import {
  deleteAIProviderSetting,
  getAIProviderSettingsView,
  upsertAIProviderSetting,
} from "@/lib/ai/services/ai-provider-settings-service";
import { aiProviderSettingDeleteSchema, aiProviderSettingInputSchema } from "@/lib/validation/ai-provider-settings";

export async function GET() {
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) =>
    getAIProviderSettingsView(tx, context),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}

export async function PUT(request: Request) {
  const parsed = aiProviderSettingInputSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) {
    return jsonError("Invalid AI provider setting.", 422, { issues: parsed.error.flatten() });
  }
  try {
    const result = await withApiTenantContext("manageBusinessSettings", (tx, context) =>
      upsertAIProviderSetting(tx, context, parsed.data),
    );
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk({ setting: result.value });
  } catch {
    return jsonError("Unable to save this AI provider setting. Check server encryption setup.", 503);
  }
}

export async function DELETE(request: Request) {
  const parsed = aiProviderSettingDeleteSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) {
    return jsonError("Invalid AI provider setting.", 422, { issues: parsed.error.flatten() });
  }
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) =>
    deleteAIProviderSetting(tx, context, parsed.data),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk({ deleted: result.value });
}
