import { redirect } from "next/navigation";
import { BusinessHolidayManager } from "@/components/settings/business-holiday-manager";
import { PageHeader } from "@/components/shared/page-header";
import { listBusinessHolidays } from "@/lib/services/business-holiday-service";
import { withApiTenantContext } from "@/lib/tenant/api";

export default async function HolidaySettingsPage() {
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) => listBusinessHolidays(tx, context));
  if (result.kind !== "ok") redirect("/dashboard");
  return <div className="space-y-6">
    <PageHeader title="Business holidays" description="Configure closures and special opening times used by workflow operating-hours conditions." />
    <BusinessHolidayManager initialHolidays={result.value.map((holiday) => ({ ...holiday, date: holiday.date.toISOString().slice(0, 10), createdAt: undefined, updatedAt: undefined }))} />
  </div>;
}
