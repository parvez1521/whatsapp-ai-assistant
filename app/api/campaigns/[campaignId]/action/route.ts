import { z } from "zod";

import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import {
  CampaignError,
  cancelCampaign,
  launchCampaign,
  pauseCampaign,
  resumeCampaign,
} from "@/lib/campaigns/campaign-service";

const actionSchema = z.object({ action: z.enum(["launch", "pause", "resume", "cancel"]) });

export async function POST(request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  const parsed = actionSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) return jsonError("Invalid action.", 422);
  try {
    const result = await withApiTenantContext("manageWhatsApp", async (tx, context) => {
      switch (parsed.data.action) {
        case "launch": return launchCampaign(tx, context, campaignId);
        case "pause": return pauseCampaign(tx, context, campaignId);
        case "resume": return resumeCampaign(tx, context, campaignId);
        case "cancel": return cancelCampaign(tx, context, campaignId);
      }
    });
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk(result.value);
  } catch (error) {
    if (error instanceof CampaignError) return jsonError(error.message, error.status);
    throw error;
  }
}
