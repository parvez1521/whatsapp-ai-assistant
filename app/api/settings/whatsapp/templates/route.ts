import { z } from "zod";
import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { listWhatsAppChannels } from "@/lib/whatsapp/channel-service";
import {
  listChannelTemplates,
  syncChannelTemplates,
  type MetaTemplateClient,
} from "@/lib/whatsapp/template-sync-service";

const syncRequestSchema = z.object({
  channelId: z.string().min(1),
});

const qaFakeTemplateClient: MetaTemplateClient = {
  async listTemplates() {
    return {
      data: [
        {
          id: "qa_tpl_pending",
          name: "appointment_reminder",
          language: "en_US",
          category: "UTILITY",
          status: "PENDING",
          components: [
            { type: "BODY", text: "Hi {{1}}, your appointment is scheduled for {{2}}." },
            { type: "FOOTER", text: "Reply STOP to opt out." },
          ],
        },
        {
          id: "qa_tpl_paused",
          name: "follow_up_check",
          language: "en_US",
          category: "UTILITY",
          status: "PAUSED",
          components: [{ type: "BODY", text: "Hello {{1}}, checking in on your request." }],
        },
      ],
      nextCursor: null,
    };
  },
};

export async function GET() {
  const result = await withApiTenantContext("manageConversations", async (tx, context) => {
    const [channels, templates] = await Promise.all([
      listWhatsAppChannels(tx, context),
      listChannelTemplates(tx, context),
    ]);
    return { channels, templates };
  });
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = syncRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid template sync payload.", 422, { issues: parsed.error.flatten() });
  }

  const useFake = process.env.META_TEMPLATE_TEST_SYNC === "true";

  const result = await withApiTenantContext("manageWhatsApp", (tx, context) =>
    syncChannelTemplates(tx, context, {
      channelId: parsed.data.channelId,
      ...(useFake ? { client: qaFakeTemplateClient } : {}),
    }),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  if (!result.value.ok) return jsonError(result.value.error, 422, result.value);
  return jsonOk(result.value);
}
