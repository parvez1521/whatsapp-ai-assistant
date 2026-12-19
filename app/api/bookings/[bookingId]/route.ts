import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { updateBookingStatus } from "@/lib/services/crm-service";
import { withApiTenantContext } from "@/lib/tenant/api";
import { updateBookingSchema } from "@/lib/validation/crm";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  const body = await parseJsonBody(request);
  const parsed = updateBookingSchema.safeParse(body);

  if (!parsed.success) {
    return jsonError("Invalid booking payload.", 422, {
      issues: parsed.error.flatten(),
    });
  }

  const { bookingId } = await params;

  try {
    const result = await withApiTenantContext("viewLeads", (tx, context) => updateBookingStatus({
      tx,
      context,
      bookingId,
      notes: parsed.data.notes,
      status: parsed.data.status,
    }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to update booking.", 404);
  }
}
