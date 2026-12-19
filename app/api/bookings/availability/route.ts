import { getBusinessAvailability } from "@/lib/booking/appointment-service";
import { addDaysToLocalDate, formatUtcDateParts } from "@/lib/booking/slot-calculator";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const fromParam = url.searchParams.get("from");
  const toParam = url.searchParams.get("to");

  if ((fromParam && !DATE_RE.test(fromParam)) || (toParam && !DATE_RE.test(toParam))) {
    return jsonError("Invalid date format. Use YYYY-MM-DD.", 422);
  }

  const result = await withApiTenantContext("viewLeads", async (tx, context) => {
    const business = await tx.business.findUniqueOrThrow({
      where: { id: context.businessId },
      select: { timezone: true },
    });
    const tz = business.timezone || "UTC";
    const today = formatUtcDateParts(new Date(), tz).date;
    const fromDate = fromParam ?? today;
    const toDate = toParam ?? addDaysToLocalDate(fromDate, 6);
    return getBusinessAvailability(tx, context, { fromDate, toDate });
  });

  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}
