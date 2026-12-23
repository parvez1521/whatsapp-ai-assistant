import { redirect } from "next/navigation";

import { CampaignManager } from "@/components/campaigns/campaign-manager";
import { PageHeader } from "@/components/shared/page-header";
import { withApiTenantContext } from "@/lib/tenant/api";
import { listContactTags } from "@/lib/services/contact-service";

export default async function CampaignsPage() {
  const result = await withApiTenantContext("manageConversations", async (tx, context) => {
    const [campaigns, templates, tags] = await Promise.all([
      tx.broadcastCampaign.findMany({
        where: { businessId: context.businessId },
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { _count: { select: { recipients: true } } },
      }),
      tx.whatsAppTemplate.findMany({
        where: { businessId: context.businessId, status: "APPROVED" },
        select: { id: true, name: true, language: true, category: true, channelId: true, components: true },
        orderBy: { name: "asc" },
      }),
      listContactTags(tx, context),
    ]);
    return { campaigns, templates, tags };
  });
  if (result.kind !== "ok") redirect("/dashboard");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Broadcast campaigns"
        description="Approved template opted-in contacts ko bhejo — segment, schedule, pause aur delivery report ke saath."
      />
      <CampaignManager
        initialCampaigns={result.value.campaigns.map((c) => ({
          id: c.id, name: c.name, status: c.status, audience: c.audience,
          scheduledAt: c.scheduledAt?.toISOString() ?? null,
          autoPausedReason: c.autoPausedReason,
          createdAt: c.createdAt.toISOString(),
          _count: c._count,
        }))}
        templates={result.value.templates}
        tags={result.value.tags}
      />
    </div>
  );
}
