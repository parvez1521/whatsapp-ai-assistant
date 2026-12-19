import { redirect } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import {
  WhatsAppTemplatesManager,
  type TemplateCatalogItem,
} from "@/components/settings/whatsapp-templates-manager";
import { withApiTenantContext } from "@/lib/tenant/api";
import { listWhatsAppChannels } from "@/lib/whatsapp/channel-service";
import { listChannelTemplates } from "@/lib/whatsapp/template-sync-service";

export default async function WhatsAppTemplatesSettingsPage() {
  const result = await withApiTenantContext("manageConversations", async (tx, context) => {
    const [channels, templates] = await Promise.all([
      listWhatsAppChannels(tx, context),
      listChannelTemplates(tx, context),
    ]);
    return { channels, templates };
  });

  if (result.kind !== "ok") redirect("/dashboard");

  const initialTemplates: TemplateCatalogItem[] = result.value.templates.map((t) => ({
    id: t.id,
    channelId: t.channelId,
    name: t.name,
    language: t.language,
    category: t.category,
    status: t.status,
    components: Array.isArray(t.components)
      ? (t.components as TemplateCatalogItem["components"])
      : [],
    rejectionReason: t.rejectionReason,
    lastSyncedAt: t.lastSyncedAt ? t.lastSyncedAt.toISOString() : null,
    lastSyncError: t.lastSyncError,
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="WhatsApp templates"
        description="Sync template approval status from your Meta WABA and preview template parameters."
      />
      <WhatsAppTemplatesManager
        channels={result.value.channels.map((ch) => ({
          id: ch.id,
          displayName: ch.displayName,
          phoneNumberId: ch.phoneNumberId,
          whatsappBusinessAccountId: ch.whatsappBusinessAccountId,
          connectionStatus: ch.connectionStatus,
        }))}
        initialTemplates={initialTemplates}
      />
    </div>
  );
}
