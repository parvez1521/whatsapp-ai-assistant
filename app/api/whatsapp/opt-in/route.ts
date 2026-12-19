import { z } from "zod";
import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import {
  getWhatsAppOptInStatus,
  recordWhatsAppOptIn,
  recordWhatsAppOptOut,
} from "@/lib/whatsapp/template-eligibility";

const optInMutationSchema = z.object({
  action: z.enum(["opt_in", "opt_out"]),
  phone: z.string().trim().min(3).max(40),
  contactId: z.string().min(1).nullable().optional(),
  source: z.string().trim().min(1).max(120).optional(),
  evidenceNote: z.string().trim().max(500).nullable().optional(),
});

export async function GET(request: Request) {
  const phone = new URL(request.url).searchParams.get("phone")?.trim();
  if (!phone) return jsonError("phone query parameter is required.", 422);

  const result = await withApiTenantContext("manageConversations", (tx, context) =>
    getWhatsAppOptInStatus(tx, context, phone),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = optInMutationSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid opt-in payload.", 422, { issues: parsed.error.flatten() });
  }

  const result = await withApiTenantContext("manageConversations", async (tx, context) => {
    if (parsed.data.action === "opt_in") {
      await recordWhatsAppOptIn(tx, context, {
        phone: parsed.data.phone,
        contactId: parsed.data.contactId,
        source: parsed.data.source ?? "staff_recorded",
        evidenceNote: parsed.data.evidenceNote ?? null,
      });
    } else {
      await recordWhatsAppOptOut(tx, context, {
        phone: parsed.data.phone,
        evidenceNote: parsed.data.evidenceNote ?? null,
      });
    }
    return getWhatsAppOptInStatus(tx, context, parsed.data.phone);
  });

  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}
