import { notFound } from "next/navigation";
import { WorkflowEditor } from "@/components/automation/workflow-editor";
import { getWorkflow } from "@/lib/automation/services/workflow-service";
import { withApiTenantContext } from "@/lib/tenant/api";

export default async function WorkflowEditorPage({ params }: { params: Promise<{ workflowId: string }> }) {
  const { workflowId } = await params;
  const result = await withApiTenantContext("manageAutomations", (tx, context) => getWorkflow(tx, context, workflowId));
  if (result.kind !== "ok" || !result.value) notFound();
  const { id, name, description, status, priority, activeVersion, draftDefinition, versions } = result.value;
  return <WorkflowEditor initialWorkflow={{
    id, name, description, status, priority, activeVersion, updatedAt: result.value.updatedAt.toISOString(),
    definition: draftDefinition,
    versions: versions.map(({ id: versionId, version, publishedAt }) => ({ id: versionId, version, publishedAt: publishedAt.toISOString() })),
  }} />;
}
