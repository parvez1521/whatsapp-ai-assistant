import { LeadTable } from "@/components/dashboard/lead-table";
import { PageHeader } from "@/components/shared/page-header";
import { redirect } from "next/navigation";
import { withTenantContext } from "@/lib/database/tenant-context";
import { listLeads } from "@/lib/services/dashboard-service";
import { hasPermission } from "@/lib/tenant/authorization";

export default async function LeadsPage() {
  const leads = await withTenantContext({}, async (tx, context) =>
    hasPermission(context.role, "viewLeads") ? listLeads(tx, context, 50) : null,
  );
  if (!leads) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <PageHeader
        title="Leads"
        description="Every captured lead lands here with contact details, service interest, and follow-up notes."
      />
      <LeadTable leads={leads} />
    </div>
  );
}
