import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { CampaignError, getCampaignReport } from "@/lib/campaigns/campaign-service";

export async function GET(_request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  try {
    const result = await withApiTenantContext("manageConversations", (tx, context) =>
      getCampaignReport(tx, context, campaignId),
    );
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    if (error instanceof CampaignError) return jsonError(error.message, error.status);
    throw error;
  }
}
