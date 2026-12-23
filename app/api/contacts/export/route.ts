import { withApiTenantContext } from "@/lib/tenant/api";
import { jsonError } from "@/lib/http/response";
import { exportContacts } from "@/lib/services/contact-service";
import { contactsToCsv } from "@/lib/services/contact-csv";

export async function GET(request: Request) {
  const tagId = new URL(request.url).searchParams.get("tagId") ?? undefined;
  const result = await withApiTenantContext("manageConversations", (tx, context) => exportContacts(tx, context, { tagId }));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return new Response(contactsToCsv(result.value), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="contacts.csv"',
    },
  });
}
