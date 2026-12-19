import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { createBusinessHoliday, listBusinessHolidays } from "@/lib/services/business-holiday-service";
import { withApiTenantContext } from "@/lib/tenant/api";
import { businessHolidaySchema } from "@/lib/validation/business";

function authError(kind: string) {
  if (kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (kind === "forbidden") return jsonError("Only business owners and administrators can manage holiday schedules.", 403);
  return null;
}

export async function GET() {
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) => listBusinessHolidays(tx, context));
  if (result.kind !== "ok") return authError(result.kind)!;
  return jsonOk(result.value);
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = businessHolidaySchema.safeParse(body);
  if (!parsed.success) return jsonError("Invalid holiday schedule.", 422, { issues: parsed.error.flatten() });
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) => createBusinessHoliday(tx, context, parsed.data));
  if (result.kind !== "ok") return authError(result.kind)!;
  return jsonOk(result.value, { status: 201 });
}
