import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { getTenantChannelCredential, markChannelVerificationError, toPublicWhatsAppChannel, updateVerifiedChannel, verifiedStoredChannel, WhatsAppChannelError } from "@/lib/whatsapp/channel-service";

export async function POST(_request: Request, { params }: { params: Promise<{ channelId: string }> }) {
  try {
    const { channelId } = await params;
    const prepared = await withApiTenantContext("manageWhatsApp", async (tx, context) => ({ context, channel: await getTenantChannelCredential(tx, context, channelId) }));
    if (prepared.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (prepared.kind === "forbidden") return jsonError("Forbidden.", 403);
    if (!prepared.value.channel) return jsonError("WhatsApp channel not found.", 404);
    try {
      const verified = await verifiedStoredChannel(prepared.value.channel);
      const saved = await withApiTenantContext("manageWhatsApp", (tx, context) => {
        if (context.businessId !== prepared.value.context.businessId) throw new WhatsAppChannelError("Workspace changed. Retry the request.", 409);
        return updateVerifiedChannel(tx, context, channelId, verified);
      });
      if (saved.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
      if (saved.kind === "forbidden") return jsonError("Forbidden.", 403);
      return jsonOk(toPublicWhatsAppChannel(saved.value));
    } catch (error) {
      if (error instanceof WhatsAppChannelError) {
        await withApiTenantContext("manageWhatsApp", (tx, context) => markChannelVerificationError(tx, context, channelId, error.code ?? "verification_failed"));
      }
      throw error;
    }
  } catch (error) {
    if (error instanceof WhatsAppChannelError) return jsonError(error.message, error.status, { code: error.code });
    return jsonError("Unable to verify this WhatsApp connection.", 502);
  }
}
