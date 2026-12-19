import { PageHeader } from "@/components/shared/page-header";
import { AIPlayground } from "@/components/ai/ai-playground";
import { requirePermission } from "@/lib/auth/session";

export default async function AIPlaygroundPage() {
  await requirePermission("manageKnowledge");
  return <div className="space-y-6"><PageHeader title="Test your assistant" description="Try questions against this business’s current AI settings and enabled knowledge sources." /><AIPlayground /></div>;
}
