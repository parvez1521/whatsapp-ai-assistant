import { upsertScheduleException } from "@/lib/booking/booking-settings-service";
import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { scheduleExceptionCreateSchema } from "@/lib/validation/booking";

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = scheduleExceptionCreateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid schedule exception payload.", 422, {
      issues: parsed.error.flatten(),
    });
  }

  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) =>
    upsertScheduleException(tx, context, parsed.data),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value, { status: 201 });
}
