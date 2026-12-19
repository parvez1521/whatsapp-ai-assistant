import { ConversationTable } from "@/components/dashboard/conversation-table";
import { PageHeader } from "@/components/shared/page-header";
import { redirect } from "next/navigation";
import { withTenantContext } from "@/lib/database/tenant-context";
import { listConversations } from "@/lib/services/dashboard-service";
import { hasPermission } from "@/lib/tenant/authorization";
import { listContactTags } from "@/lib/services/contact-service";
import Link from "next/link";

export default async function ConversationsPage({ searchParams }: { searchParams: Promise<{ tagId?: string }> }) {
  const { tagId } = await searchParams;
  const data = await withTenantContext({}, async (tx, context) => {
    const [conversations, tags, agentMemberships] = await Promise.all([
      listConversations(tx, context, 50, context.role === "AGENT" ? context.userId : undefined, tagId),
      listContactTags(tx, context),
      hasPermission(context.role, "assignConversations")
        ? tx.organizationMember.findMany({
            where: { organizationId: context.organizationId, role: "AGENT" },
            select: { user: { select: { id: true, name: true, email: true } } },
          })
        : Promise.resolve([]),
    ]);
    return { conversations, tags, agents: hasPermission(context.role, "assignConversations") ? agentMemberships.map(({ user }) => user) : undefined };
  });
  if (!data) redirect("/sign-in");
  const { conversations, agents, tags } = data;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Conversations"
        description="Review the latest customer interactions and see which threads still require manual attention."
      />
      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border bg-white p-4">
        <label className="grid gap-1 text-xs font-medium text-muted-foreground">Filter by contact tag
          <select name="tagId" defaultValue={tagId ?? ""} className="h-10 min-w-48 rounded-md border bg-white px-3 text-sm text-foreground">
            <option value="">All tags</option>
            {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
          </select>
        </label>
        <button className="h-10 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground" type="submit">Filter</button>
        {tagId && <Link className="py-2 text-sm text-muted-foreground underline" href="/conversations">Clear</Link>}
      </form>
      <ConversationTable conversations={conversations} title="Conversation history" agents={agents} />
    </div>
  );
}
