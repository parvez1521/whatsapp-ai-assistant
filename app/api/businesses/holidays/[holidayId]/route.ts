import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { deleteBusinessHoliday, updateBusinessHoliday } from "@/lib/services/business-holiday-service";
import { withApiTenantContext } from "@/lib/tenant/api";
import { businessHolidaySchema } from "@/lib/validation/business";

type RouteContext = { params: Promise<{ holidayId: string }> };
function authError(kind: string) {
  if (kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (kind === "forbidden") return jsonError("Only business owners and administrators can manage holiday schedules.", 403);
  return null;
}

export async function PUT(request: Request, route: RouteContext) {
  const { holidayId } = await route.params;
  const body = await parseJsonBody(request);
  const parsed = businessHolidaySchema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid holiday schedule.", 422, { issues: parsed.error.flatten() });
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) => updateBusinessHoliday(tx, context, holidayId, parsed.data));
  if (result.kind !== "ok") return authError(result.kind)!;
  return result.value ? jsonOk(result.value) : jsonError("Holiday not found.", 404);
}

export async function DELETE(_request: Request, route: RouteContext) {
  const { holidayId } = await route.params;
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) => deleteBusinessHoliday(tx, context, holidayId));
  if (result.kind !== "ok") return authError(result.kind)!;
  return result.value ? jsonOk({ deleted: true }) : jsonError("Holiday not found.", 404);
}
