import {
  BookingConflictError,
  BookingNotFoundError,
  BookingValidationError,
  confirmAppointmentInTx,
} from "@/lib/booking/appointment-service";
import { listBookingAppointments } from "@/lib/booking/booking-settings-service";
import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { confirmAppointmentSchema } from "@/lib/validation/booking";

export async function GET() {
  const result = await withApiTenantContext("viewLeads", (tx, context) =>
    listBookingAppointments(tx, context),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk({ appointments: result.value });
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = confirmAppointmentSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid appointment confirmation payload.", 422, {
      issues: parsed.error.flatten(),
    });
  }

  try {
    const result = await withApiTenantContext("viewLeads", (tx, context) =>
      confirmAppointmentInTx(tx, context, {
        bookingRequestId: parsed.data.bookingRequestId,
        conversationId: parsed.data.conversationId,
        customerName: parsed.data.customerName,
        customerPhone: parsed.data.customerPhone,
        serviceRequested: parsed.data.serviceRequested,
        startAt: new Date(parsed.data.startAt),
        endAt: new Date(parsed.data.endAt),
        notes: parsed.data.notes,
      }),
    );
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value, { status: 201 });
  } catch (error) {
    if (error instanceof BookingConflictError) return jsonError(error.message, 409);
    if (error instanceof BookingNotFoundError) return jsonError(error.message, 404);
    if (error instanceof BookingValidationError) return jsonError(error.message, 400);
    return jsonError(error instanceof Error ? error.message : "Unable to confirm appointment.", 500);
  }
}
