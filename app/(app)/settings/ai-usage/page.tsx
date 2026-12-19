import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getAIUsageSummary, isAIUsageAdmin } from "@/lib/ai/services/usage-service";
import { redirect } from "next/navigation";
import { withTenantContext } from "@/lib/database/tenant-context";
import { hasPermission } from "@/lib/tenant/authorization";

export default async function AIUsagePage() {
  const summary = await withTenantContext({}, async (tx, context) => {
    if (!hasPermission(context.role, "viewAnalytics")) return null;
    return getAIUsageSummary(tx, context, { includeAllOrganizations: isAIUsageAdmin(context.userId) });
  });
  if (!summary) redirect("/dashboard");
  const tiles = [
    ["Cloudflare requests today", `${summary.global.requests} / ${summary.global.cap}`],
    ["Organization requests", `${summary.organization.requests} / ${summary.organization.cap}`],
    ["Successful generations", String(summary.successful)],
    ["Failed / limited", `${summary.failed} / ${summary.limitReached}`],
    ["Average response time", `${summary.averageResponseTimeMs} ms`],
    ["Provider quota status", summary.global.quotaExhausted ? "Quota exhausted" : "No exhaustion reported"],
  ];
  return <div className="space-y-6"><PageHeader title="AI usage" description="Daily app request caps are protection controls. They do not predict or equal Cloudflare Neurons." /><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{tiles.map(([label, value]) => <Card key={label}><CardContent className="p-5"><p className="text-sm text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-semibold">{value}</p></CardContent></Card>)}</div><Card><CardContent className="p-5"><h2 className="font-semibold">Usage notes</h2><p className="mt-2 text-sm text-muted-foreground">{summary.usageWarning}</p><p className="mt-2 text-sm text-muted-foreground">All organizations share the platform’s Cloudflare allowance. If a daily cap or provider quota is reached, the app uses deterministic rules or asks for human help. It never switches to a paid provider.</p>{summary.byOrganization.length > 0 && <div className="mt-5"><h3 className="font-medium">Platform organizations today</h3><ul className="mt-2 space-y-1 text-sm">{summary.byOrganization.map((row) => <li key={row.organizationId}>{row.organizationName}: {row.generations} generations · {row.responseTimeMsTotal} ms total response time</li>)}</ul></div>}</CardContent></Card></div>;
}
