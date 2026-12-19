import { PageHeader } from "@/components/shared/page-header";
import { KnowledgeManager } from "@/components/knowledge/knowledge-manager";
import { redirect } from "next/navigation";
import { withTenantContext } from "@/lib/database/tenant-context";
import { hasPermission } from "@/lib/tenant/authorization";

export default async function KnowledgeSettingsPage() {
  const documents = await withTenantContext({}, async (tx, context) =>
    hasPermission(context.role, "manageKnowledge")
      ? tx.knowledgeDocument.findMany({ where: { businessId: context.businessId }, orderBy: { updatedAt: "desc" }, select: { id: true, title: true, category: true, sourceType: true, status: true, enabled: true, content: true, processingError: true } })
      : null,
  );
  if (!documents) redirect("/dashboard");
  return <div className="space-y-6"><PageHeader title="Business knowledge" description="Add and manage business facts the assistant can retrieve. Existing FAQs remain available in FAQ settings." /><KnowledgeManager initialDocuments={documents.map((document) => ({ ...document, content: document.content.slice(0, 500) }))} /></div>;
}
