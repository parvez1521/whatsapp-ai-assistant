import { withApiTenantContext } from "@/lib/tenant/api";
import { jsonError, jsonOk } from "@/lib/http/response";
import { importContacts } from "@/lib/services/contact-service";
import { parseContactImportCsv } from "@/lib/services/contact-csv";

const MAX_CSV_BYTES = 1024 * 1024;

export async function POST(request: Request) {
  const text = await request.text();
  if (text.length > MAX_CSV_BYTES) return jsonError("CSV file is too large (max 1 MB).", 413);
  const parsed = parseContactImportCsv(text);
  if (!parsed.rows.length) {
    return jsonError("No valid contacts found. CSV needs a phone column with valid numbers.", 422, { invalid: parsed.invalid });
  }
  const result = await withApiTenantContext("manageContactTags", (tx, context) => importContacts(tx, context, parsed.rows));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk({ ...result.value, invalid: parsed.invalid, total: parsed.rows.length + parsed.invalid });
}
