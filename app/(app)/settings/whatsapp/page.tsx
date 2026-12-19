import { WhatsAppChannelManager } from "@/components/settings/whatsapp-channel-manager";
import { PageHeader } from "@/components/shared/page-header";
import { redirect } from "next/navigation";
import { withTenantContext } from "@/lib/database/tenant-context";
import { hasPermission } from "@/lib/tenant/authorization";
import { env } from "@/lib/env";
import { listWhatsAppChannels } from "@/lib/whatsapp/channel-service";

export default async function WhatsAppSettingsPage() {
  const channels = await withTenantContext({}, async (tx, context) =>
    hasPermission(context.role, "manageWhatsApp") ? listWhatsAppChannels(tx, context) : null,
  );
  if (!channels) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <PageHeader
        title="WhatsApp setup"
        description="Connect and verify each business number. Credentials are encrypted separately for this workspace."
      />
      <WhatsAppChannelManager
        initialChannels={channels.map((channel) => ({
          ...channel,
          lastVerifiedAt: channel.lastVerifiedAt?.toISOString() ?? null,
        }))}
        webhookUrl={`${env.APP_BASE_URL.replace(/\/$/, "")}/api/webhook/whatsapp`}
      />
    </div>
  );
}
