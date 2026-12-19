import { formatDistanceToNow } from "date-fns";
import { MessageSquareOff } from "lucide-react";
import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import type { ConversationListItem } from "@/types/domain";
import { ConversationStatusForm } from "@/components/dashboard/conversation-status-form";
import { ConversationAssignmentForm } from "@/components/dashboard/conversation-assignment-form";

export function ConversationTable({
  conversations,
  title = "Recent conversations",
  agents,
}: {
  conversations: ConversationListItem[];
  title?: string;
  agents?: Array<{ id: string; name: string | null; email: string }>;
}) {
  if (!conversations.length) {
    return (
      <EmptyState
        icon={MessageSquareOff}
        title="No conversations yet"
        description="Inbound WhatsApp messages will appear here once the webhook is connected and active."
      />
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
            <tr>
              <th className="pb-3 pr-4 font-medium">Customer</th>
              <th className="pb-3 pr-4 font-medium">Last message</th>
              <th className="pb-3 pr-4 font-medium">Status</th>
              {agents && <th className="pb-3 pr-4 font-medium">Assigned to</th>}
              <th className="pb-3 font-medium">Updated</th>
            </tr>
          </thead>
          <tbody>
            {conversations.map((conversation) => (
              <tr key={conversation.id} className="border-t border-border/70">
                <td className="py-4 pr-4 align-top">
                  <Link className="font-semibold hover:text-primary" href={`/conversations/${conversation.id}`}>{conversation.customerName || "Unknown customer"}</Link>
                  <div className="text-muted-foreground">{conversation.customerPhone}</div>
                  {conversation.tags.length > 0 && <div className="mt-2 flex flex-wrap gap-1">{conversation.tags.map((tag) => <span key={tag.id} className="rounded-full px-2 py-0.5 text-[10px] font-medium" style={{ backgroundColor: `${tag.color}18`, color: tag.color }}>{tag.name}</span>)}</div>}
                  {conversation.channelPhoneNumber ? <div className="mt-1 text-xs text-muted-foreground">WhatsApp · {conversation.channelPhoneNumber}</div> : null}
                </td>
                <td className="max-w-md py-4 pr-4 align-top text-muted-foreground">{conversation.lastMessagePreview}</td>
                <td className="py-4 pr-4 align-top">
                  <div className="space-y-2">
                    <StatusBadge status={conversation.status} />
                    <ConversationStatusForm conversationId={conversation.id} status={conversation.status} />
                    {conversation.unansweredCount > 0 ? (
                      <div className="text-xs text-muted-foreground">
                        {conversation.unansweredCount} pending follow-up
                      </div>
                    ) : null}
                  </div>
                </td>
                {agents && (
                  <td className="min-w-48 py-4 pr-4 align-top">
                    <ConversationAssignmentForm
                      conversationId={conversation.id}
                      assignedToUserId={conversation.assignedToUserId}
                      agents={agents}
                    />
                  </td>
                )}
                <td className="py-4 align-top text-muted-foreground">
                  {formatDistanceToNow(new Date(conversation.lastMessageAt), { addSuffix: true })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
