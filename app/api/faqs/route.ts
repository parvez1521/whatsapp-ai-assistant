import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { getBusinessWorkspace, upsertFaq } from "@/lib/services/business-service";
import { withApiTenantContext } from "@/lib/tenant/api";
import { faqSchema } from "@/lib/validation/business";

export async function GET() {
  const result = await withApiTenantContext("manageKnowledge", async (tx, context) => (await getBusinessWorkspace(tx, context))?.faqs ?? []);
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = faqSchema.safeParse(body);

  if (!parsed.success) {
    return jsonError("Invalid FAQ payload.", 422, {
      issues: parsed.error.flatten(),
    });
  }

  const result = await withApiTenantContext("manageKnowledge", (tx, context) => upsertFaq({ tx, context, input: parsed.data }));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value, { status: 201 });
}
