import { redirect } from "next/navigation";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { PageHeader } from "@/components/shared/page-header";
import { getOnboardingState } from "@/lib/onboarding/onboarding-service";
import { withApiTenantContext } from "@/lib/tenant/api";

export default async function OnboardingPage() {
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) =>
    getOnboardingState(tx, context),
  );
  if (result.kind !== "ok") redirect("/dashboard");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guided setup"
        description="Complete or skip each setup step to prepare your AI receptionist workspace."
      />
      <OnboardingWizard
        initialState={{
          ...result.value,
          completedAt: result.value.completedAt ? result.value.completedAt.toISOString() : null,
        }}
      />
    </div>
  );
}
