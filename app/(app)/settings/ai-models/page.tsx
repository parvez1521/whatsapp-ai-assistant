import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { AIModelsManager } from "@/components/settings/ai-models-manager";
import { getAIProviderSettingsView } from "@/lib/ai/services/ai-provider-settings-service";
import { withTenantContext } from "@/lib/database/tenant-context";
import { hasPermission } from "@/lib/tenant/authorization";

export default async function AIModelsPage() {
  const view = await withTenantContext({}, async (tx, context) => {
    if (!hasPermission(context.role, "manageBusinessSettings")) return null;
    return getAIProviderSettingsView(tx, context);
  });
  if (!view) redirect("/dashboard");
  return (
    <div className="space-y-6">
      <PageHeader
        title="AI models"
        description="Free AI providers in quality-first order. The assistant tries them top to bottom and falls through on errors or rate limits, ending with Cloudflare and then safe built-in rules. It never switches to a paid provider."
      />
      <AIModelsManager initialPayload={view} />
    </div>
  );
}
