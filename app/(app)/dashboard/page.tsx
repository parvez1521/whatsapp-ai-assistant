import { CalendarRange, MessageSquareText, PhoneCall, TriangleAlert } from "lucide-react";

import { ConversationTable } from "@/components/dashboard/conversation-table";
import { StatCard } from "@/components/dashboard/stat-card";
import { TrendChart } from "@/components/dashboard/trend-chart";
import { PageHeader } from "@/components/shared/page-header";
import { redirect } from "next/navigation";
import { withTenantContext } from "@/lib/database/tenant-context";
import { getDashboardSummary, listConversations } from "@/lib/services/dashboard-service";
import { hasPermission } from "@/lib/tenant/authorization";

export default async function DashboardPage() {
  const data = await withTenantContext({}, async (tx, context) => {
    if (!hasPermission(context.role, "viewAnalytics")) return null;
    const [summary, conversations, agentMemberships] = await Promise.all([
      getDashboardSummary(tx, context),
      listConversations(tx, context),
      hasPermission(context.role, "assignConversations")
        ? tx.organizationMember.findMany({
            where: { organizationId: context.organizationId, role: "AGENT" },
            select: { user: { select: { id: true, name: true, email: true } } },
          })
        : Promise.resolve([]),
    ]);
    return { summary, conversations, agents: hasPermission(context.role, "assignConversations") ? agentMemberships.map(({ user }) => user) : undefined };
  });
  if (!data) redirect("/sign-in");
  const { summary, conversations, agents } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        description="Track inbound conversations, captured leads, booking requests, and messages that still need a human follow-up."
      />

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total conversations"
          description="All WhatsApp conversations stored in the workspace."
          value={summary.totalConversations}
          icon={MessageSquareText}
        />
        <StatCard
          title="Leads captured"
          description="Customer records captured by the receptionist workflow."
          value={summary.leadsCaptured}
          icon={PhoneCall}
        />
        <StatCard
          title="Booking requests"
          description="Manual booking requests awaiting follow-up."
          value={summary.bookingRequests}
          icon={CalendarRange}
        />
        <StatCard
          title="Needs follow-up"
          description="Conversations flagged for a human response."
          value={summary.unansweredMessages}
          icon={TriangleAlert}
        />
      </div>

      <TrendChart trends7d={summary.trends7d} trends30d={summary.trends30d} aiResolvedPercent30d={summary.aiResolvedPercent30d} />

      <ConversationTable conversations={conversations} agents={agents} />
    </div>
  );
}
