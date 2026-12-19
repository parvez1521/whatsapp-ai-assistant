import { redirect } from "next/navigation";

import { PageHeader } from "@/components/shared/page-header";
import { TeamManager } from "@/components/settings/team-manager";
import { listOrganizationMembers } from "@/lib/services/organization-service";
import { hasPermission } from "@/lib/tenant/authorization";
import { withTenantContext } from "@/lib/database/tenant-context";

export default async function TeamSettingsPage() {
  const data = await withTenantContext({}, async (tx, context) => {
    if (!hasPermission(context.role, "manageMembers")) return null;
    return { members: await listOrganizationMembers(tx, context), role: context.role };
  });
  if (!data) redirect("/dashboard");
  const { members, role } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team and access"
        description="Manage who belongs to this organization and what they can do."
      />
      <TeamManager initialMembers={members} currentRole={role as "OWNER" | "ADMIN"} />
    </div>
  );
}
