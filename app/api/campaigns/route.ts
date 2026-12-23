import { z } from "zod";

import { parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { CampaignError, createCampaign } from "@/lib/campaigns/campaign-service";

const createSchema = z.object({
  name: z.string().trim().min(1).max(200),
  channelId: z.string().min(1),
  templateId: z.string().min(1),
  audience: z.enum(["ALL_OPTED_IN", "TAG"]).default("ALL_OPTED_IN"),
  tagId: z.string().min(1).nullable().optional(),
  paramMapping: z.array(z.string().max(500)).max(10).default([]),
  scheduledAt: z.string().datetime().nullable().optional(),
});

export async function GET() {
  const result = await withApiTenantContext("manageConversations", async (tx, context) => {
    const campaigns = await tx.broadcastCampaign.findMany({
      where: { businessId: context.businessId },
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { _count: { select: { recipients: true } } },
    });
    const templates = await tx.whatsAppTemplate.findMany({
      where: { businessId: context.businessId, status: "APPROVED" },
      select: { id: true, name: true, language: true, category: true, channelId: true, components: true },
      orderBy: { name: "asc" },
    });
    return { campaigns, templates };
  });
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}

export async function POST(request: Request) {
  const parsed = createSchema.safeParse(await parseJsonBody(request));
  if (!parsed.success) return jsonError("Invalid campaign payload.", 422, { issues: parsed.error.flatten() });
  try {
    const result = await withApiTenantContext("manageWhatsApp", (tx, context) =>
      createCampaign(tx, context, {
        ...parsed.data,
        tagId: parsed.data.tagId ?? null,
        scheduledAt: parsed.data.scheduledAt ? new Date(parsed.data.scheduledAt) : null,
      }),
    );
    if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
    if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
    return jsonOk({ campaign: result.value });
  } catch (error) {
    if (error instanceof CampaignError) return jsonError(error.message, error.status);
    throw error;
  }
}
