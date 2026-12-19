import { deleteScheduleException } from "@/lib/booking/booking-settings-service";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ exceptionId: string }> },
) {
  const { exceptionId } = await params;
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) =>
    deleteScheduleException(tx, context, exceptionId),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  if (!result.value) return jsonError("Schedule exception not found.", 404);
  return jsonOk({ deleted: true });
}
