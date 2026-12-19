import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { parseJsonBody } from "@/lib/http/request";
import {
  disconnectWhatsAppChannel,
  getTenantChannelCredential,
  persistChannelCredentials,
  toPublicWhatsAppChannel,
  verifyWhatsAppCredentials,
  WhatsAppChannelError,
} from "@/lib/whatsapp/channel-service";
import { updateWhatsAppChannelCredentialsSchema } from "@/lib/validation/whatsapp-channel";

type RouteContext = { params: Promise<{ channelId: string }> };

export async function PUT(request: Request, { params }: RouteContext) {
  const parsed = updateWhatsAppChannelCredentialsSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) return jsonError("Invalid WhatsApp credentials.", 422, { issues: parsed.error.flatten() });

  try {
    const { channelId } = await params;
    const prepared = await withApiTenantContext("manageWhatsApp", async (tx, context) => ({ context, channel: await getTenantChannelCredential(tx, context, channelId) }));
    if (prepared.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (prepared.kind === "forbidden") return jsonError("Forbidden.", 403);
    if (!prepared.value.channel) return jsonError("WhatsApp channel not found.", 404);
    const verified = await verifyWhatsAppCredentials({ phoneNumberId: parsed.data.phoneNumberId, wabaId: parsed.data.whatsappBusinessAccountId, accessToken: parsed.data.accessToken });
    const result = await withApiTenantContext("manageWhatsApp", async (tx, context) => {
      if (context.businessId !== prepared.value.context.businessId) throw new WhatsAppChannelError("Workspace changed. Retry the request.", 409);
      return persistChannelCredentials(tx, context, channelId, { ...parsed.data, verified });
    });
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(toPublicWhatsAppChannel(result.value));
  } catch (error) {
    if (error instanceof WhatsAppChannelError) return jsonError(error.message, error.status, { code: error.code });
    return jsonError("Unable to update WhatsApp credentials.", 502);
  }
}

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const { channelId } = await params;
    const result = await withApiTenantContext("manageWhatsApp", (tx, context) => disconnectWhatsAppChannel(tx, context, channelId));
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(toPublicWhatsAppChannel(result.value));
  } catch (error) {
    if (error instanceof WhatsAppChannelError) return jsonError(error.message, error.status, { code: error.code });
    return jsonError("Unable to disconnect this WhatsApp number.", 500);
  }
}
