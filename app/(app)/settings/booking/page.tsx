import { redirect } from "next/navigation";
import { BookingSettingsManager } from "@/components/settings/booking-settings-manager";
import { PageHeader } from "@/components/shared/page-header";
import { getBookingConfiguration } from "@/lib/booking/booking-settings-service";
import { withApiTenantContext } from "@/lib/tenant/api";

export default async function BookingSettingsPage() {
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) =>
    getBookingConfiguration(tx, context),
  );
  if (result.kind !== "ok") redirect("/dashboard");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Booking availability"
        description="Configure weekly appointment hours, date exceptions, slot duration, buffers, and capacity."
      />
      <BookingSettingsManager
        timezone={result.value.timezone}
        initialSettings={result.value.settings}
        initialRules={result.value.scheduleRules}
        initialExceptions={result.value.exceptions}
      />
    </div>
  );
}
