import { redirect } from "next/navigation";
import { WorkflowList } from "@/components/automation/workflow-list";
import { listWorkflows } from "@/lib/automation/services/workflow-service";
import { withApiTenantContext } from "@/lib/tenant/api";

export default async function AutomationsPage() {
  const result = await withApiTenantContext("manageAutomations", (tx, context) => listWorkflows(tx, context));
  if (result.kind !== "ok") redirect("/dashboard");
  const workflows = result.value.map((workflow) => ({ ...workflow, updatedAt: workflow.updatedAt.toISOString() }));
  return <WorkflowList initialWorkflows={workflows} />;
}
