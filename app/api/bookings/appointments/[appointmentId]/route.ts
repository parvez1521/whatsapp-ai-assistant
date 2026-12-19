import {
  BookingConflictError,
  BookingNotFoundError,
  BookingValidationError,
  cancelAppointmentInTx,
  rescheduleAppointmentInTx,
} from "@/lib/booking/appointment-service";
import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { updateAppointmentSchema } from "@/lib/validation/booking";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ appointmentId: string }> },
) {
  const body = await parseJsonBody(request);
  const parsed = updateAppointmentSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid appointment update payload.", 422, {
      issues: parsed.error.flatten(),
    });
  }

  const { appointmentId } = await params;

  try {
    const result = await withApiTenantContext("viewLeads", async (tx, context) => {
      if (parsed.data.action === "reschedule") {
        return rescheduleAppointmentInTx(tx, context, {
          appointmentId,
          startAt: new Date(parsed.data.startAt),
          endAt: new Date(parsed.data.endAt),
          notes: parsed.data.notes,
        });
      }
      const cancelled = await cancelAppointmentInTx(tx, context, {
        appointmentId,
        notes: parsed.data.notes,
      });
      return cancelled.appointment;
    });
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    if (error instanceof BookingConflictError) return jsonError(error.message, 409);
    if (error instanceof BookingNotFoundError) return jsonError(error.message, 404);
    if (error instanceof BookingValidationError) return jsonError(error.message, 400);
    return jsonError(error instanceof Error ? error.message : "Unable to update appointment.", 500);
  }
}
