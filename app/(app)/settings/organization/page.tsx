import { PageHeader } from "@/components/shared/page-header";
import { OrganizationNameForm } from "@/components/settings/organization-name-form";
import { redirect } from "next/navigation";
import { withTenantContext } from "@/lib/database/tenant-context";
import { hasPermission } from "@/lib/tenant/authorization";

export default async function OrganizationSettingsPage() {
  const data = await withTenantContext({}, async (tx, context) => ({
    organization: await tx.organization.findUniqueOrThrow({ where: { id: context.organizationId }, select: { name: true } }),
    role: context.role,
  }));
  if (!data) redirect("/sign-in");

  return (
    <div className="space-y-6">
      <PageHeader title="Organization" description="Review organization details and access. Owners can update the name." />
      {hasPermission(data.role, "manageOrganization") ? (
        <OrganizationNameForm initialName={data.organization.name} />
      ) : (
        <div className="rounded-2xl border border-border bg-white p-5">
          <p className="text-sm text-muted-foreground">Organization name</p>
          <p className="mt-1 font-semibold">{data.organization.name}</p>
        </div>
      )}
    </div>
  );
}
