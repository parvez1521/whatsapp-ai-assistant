import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { parseJsonBody } from "@/lib/http/request";
import { getConnectChannelId, listWhatsAppChannels, persistConnectedChannel, toPublicWhatsAppChannel, verifyWhatsAppCredentials, WhatsAppChannelError } from "@/lib/whatsapp/channel-service";
import { connectWhatsAppChannelSchema } from "@/lib/validation/whatsapp-channel";

export async function GET() {
  const result = await withApiTenantContext("manageWhatsApp", async (tx, context) => listWhatsAppChannels(tx, context));
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk({ channels: result.value });
}

export async function POST(request: Request) {
  const body = await parseJsonBody(request);
  const parsed = connectWhatsAppChannelSchema.safeParse(body);

  if (!parsed.success) {
    return jsonError("Invalid WhatsApp configuration.", 422, {
      issues: parsed.error.flatten(),
    });
  }

  try {
    const prepared = await withApiTenantContext("manageWhatsApp", async (tx, context) => ({ context, channelId: await getConnectChannelId(tx, context, parsed.data.phoneNumberId) }));
    if (prepared.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (prepared.kind === "forbidden") return jsonError("Forbidden.", 403);
    const verified = await verifyWhatsAppCredentials({ phoneNumberId: parsed.data.phoneNumberId, wabaId: parsed.data.whatsappBusinessAccountId, accessToken: parsed.data.accessToken });
    const result = await withApiTenantContext("manageWhatsApp", (tx, context) => persistConnectedChannel(tx, context, { ...parsed.data, channelId: prepared.value.channelId, verified }));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(toPublicWhatsAppChannel(result.value), { status: 201 });
  } catch (error) {
    if (error instanceof WhatsAppChannelError) return jsonError(error.message, error.status, { code: error.code });
    return jsonError("Unable to connect this WhatsApp number.", 502);
  }
}
