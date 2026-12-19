import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { deleteFaq, upsertFaq } from "@/lib/services/business-service";
import { withApiTenantContext } from "@/lib/tenant/api";
import { faqSchema } from "@/lib/validation/business";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ faqId: string }> },
) {
  const body = await parseJsonBody<Record<string, unknown>>(request);
  const { faqId } = await params;
  const parsed = faqSchema.safeParse({
    ...body,
    id: faqId,
  });

  if (!parsed.success) {
    return jsonError("Invalid FAQ payload.", 422, {
      issues: parsed.error.flatten(),
    });
  }

  try {
    const result = await withApiTenantContext("manageKnowledge", (tx, context) => upsertFaq({ tx, context, input: parsed.data }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to update FAQ.", 404);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ faqId: string }> },
) {
  const { faqId } = await params;

  try {
    const result = await withApiTenantContext("manageKnowledge", (tx, context) => deleteFaq({ tx, context, faqId }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk({ ok: true });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to delete FAQ.", 404);
  }
}
