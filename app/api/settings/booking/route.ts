import {
  getBookingConfiguration,
  saveBookingConfiguration,
} from "@/lib/booking/booking-settings-service";
import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { bookingSettingsUpdateSchema } from "@/lib/validation/booking";

export async function GET() {
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) =>
    getBookingConfiguration(tx, context),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}

export async function PUT(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = bookingSettingsUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid booking settings payload.", 422, {
      issues: parsed.error.flatten(),
    });
  }

  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) =>
    saveBookingConfiguration(tx, context, parsed.data),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}
