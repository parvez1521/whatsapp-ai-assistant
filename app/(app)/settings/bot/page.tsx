import { BotSettingsForm } from "@/components/forms/bot-settings-form";
import { PageHeader } from "@/components/shared/page-header";
import { requireCurrentBusiness, requirePermission } from "@/lib/auth/session";
import { Card, CardContent } from "@/components/ui/card";
import { env } from "@/lib/env";
import { CloudflareWorkersAIProvider } from "@/lib/ai/providers/cloudflare-workers-ai";

export default async function BotSettingsPage() {
  await requirePermission("manageBusinessSettings");
  const { business } = await requireCurrentBusiness();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Bot settings"
        description="Control tone of voice, escalation behavior, and the business context the receptionist uses for each reply."
      />
      <Card><CardContent className="flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-semibold">AI provider</p><p className="text-sm text-muted-foreground">Model is set at the server level so workspaces cannot select an unapproved provider.</p></div><div className="text-sm sm:text-right"><p className="font-medium">{CloudflareWorkersAIProvider.isConfigured() ? "Cloudflare Workers AI" : "Rules fallback (Cloudflare not configured)"}</p><p className="text-muted-foreground">{env.CLOUDFLARE_AI_TEXT_MODEL}</p></div></CardContent></Card>
      <BotSettingsForm
        initialValues={{
          openingHours: business.botSetting?.openingHours ?? "",
          servicesOffered: business.botSetting?.servicesOffered ?? "",
          pricingNotes: business.botSetting?.pricingNotes ?? "",
          toneOfVoice: business.botSetting?.toneOfVoice ?? "",
          businessDescription: business.botSetting?.businessDescription ?? "",
          responseLanguage: business.botSetting?.responseLanguage ?? "AUTO",
          responseStyle: business.botSetting?.responseStyle ?? "FRIENDLY",
          customInstructions: business.botSetting?.customInstructions ?? "",
          greetingMessage: business.botSetting?.greetingMessage ?? "",
          fallbackMessage: business.botSetting?.fallbackMessage ?? "",
          maxResponseLength: business.botSetting?.maxResponseLength ?? 400,
          escalationMessage:
            business.botSetting?.escalationMessage ??
            "Thanks for your message. A team member will get back to you shortly.",
          leadCaptureEnabled: business.botSetting?.leadCaptureEnabled ?? true,
          bookingCaptureEnabled: business.botSetting?.bookingCaptureEnabled ?? true,
          autoReplyEnabled: business.botSetting?.autoReplyEnabled ?? true,
        }}
      />
    </div>
  );
}
