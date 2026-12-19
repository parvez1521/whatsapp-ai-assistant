import { PageHeader } from "@/components/shared/page-header";
import { OperationsDashboard } from "@/components/operations/operations-dashboard";
import { requireCurrentSession } from "@/lib/auth/session";
import { isOperationsAdmin } from "@/lib/queue/operations";
import { redirect } from "next/navigation";

export default async function OperationsPage() {
  const session = await requireCurrentSession();
  if (!isOperationsAdmin(session.user.id)) redirect("/dashboard");
  return <div className="space-y-6"><PageHeader title="Platform operations" description="Queue health and safe retry controls for allowlisted platform operators. Ambiguous outbound messages cannot be resent here." /><OperationsDashboard /></div>;
}
