import { notFound } from "next/navigation";

import { ManualReplyForm } from "@/components/dashboard/manual-reply-form";
import { InternalNoteForm } from "@/components/dashboard/internal-note-form";
import { ConversationAIControl } from "@/components/dashboard/conversation-ai-control";
import { OptInStatusCard } from "@/components/dashboard/opt-in-status-card";
import { PageHeader } from "@/components/shared/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { withTenantContext } from "@/lib/database/tenant-context";
import { getConversationDetails } from "@/lib/services/conversation-service";
import { getWhatsAppOptInStatus } from "@/lib/whatsapp/template-eligibility";

export default async function ConversationDetailPage({ params }: { params: Promise<{ conversationId: string }> }) {
  const { conversationId } = await params;
  const data = await withTenantContext({}, async (tx, context) => {
    const conv = await getConversationDetails(tx, context, conversationId);
    if (!conv) return null;
    const optIn = await getWhatsAppOptInStatus(tx, context, conv.customerPhone);
    return { conversation: conv, optIn };
  });
  if (!data) notFound();
  const { conversation, optIn } = data;
  const hasAmbiguousMessage = conversation.messages.some((message) => message.direction === "OUTBOUND" && message.deliveryStatus === "AMBIGUOUS");
  const canReply = Boolean(
    conversation.messages.some((message) => message.direction === "INBOUND") &&
    conversation.whatsappChannel?.connectionStatus === "CONNECTED" && !hasAmbiguousMessage,
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={conversation.customerName || conversation.customerPhone}
        description={`${conversation.customerPhone} · WhatsApp ${conversation.whatsappChannel?.displayPhoneNumber ?? conversation.whatsappChannel?.phoneNumberId ?? "channel unavailable"}`}
      />
      <ConversationAIControl key={String(conversation.autoReplyPaused)} conversationId={conversation.id} initiallyPaused={conversation.autoReplyPaused} />
      <OptInStatusCard
        phone={conversation.customerPhone}
        contactId={conversation.contactId}
        initialOptedIn={optIn.optedIn}
        initialOptedOut={optIn.optedOut}
        initialSource={optIn.record?.source ?? null}
        initialEvidenceNote={optIn.record?.evidenceNote ?? null}
      />
      <InternalNoteForm conversationId={conversation.id} initialNotes={conversation.notes} />
      {conversation.assignmentHistory.length > 0 && <Card><CardHeader><CardTitle>Assignment history</CardTitle></CardHeader><CardContent className="space-y-2">{conversation.assignmentHistory.map((assignment) => <div key={assignment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"><span>{assignment.assignedTo?.name || assignment.assignedTo?.email || "Unassigned"} <span className="text-muted-foreground">· {assignment.source === "AUTOMATION" ? "Automation" : `Assigned by ${assignment.assignedBy?.name || "a team member"}`}</span></span><time className="text-xs text-muted-foreground">{new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(assignment.createdAt)}</time></div>)}</CardContent></Card>}
      <Card>
        <CardHeader><CardTitle>Messages</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {conversation.messages.length ? conversation.messages.map((message) => (
            <div key={message.id} className={`flex ${message.direction === "OUTBOUND" ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-3xl rounded-2xl px-4 py-3 ${message.direction === "OUTBOUND" ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground"}`}>
                <p className="whitespace-pre-wrap text-sm">{message.content}</p>
                {message.direction === "OUTBOUND" && message.deliveryStatus === "AMBIGUOUS" && <p role="status" className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs font-medium text-amber-950">Delivery outcome unknown. WhatsApp may have accepted this message. Do not resend until a provider status update is reconciled.</p>}
                <p className="mt-2 text-xs opacity-70">{message.role === "CUSTOMER" ? "Customer" : message.role === "HUMAN" ? "Team member" : "AI assistant"} · {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(message.providerTimestamp ?? message.createdAt)}{message.direction === "OUTBOUND" ? ` · ${message.deliveryStatus.toLowerCase()}` : ""}</p>
                {message.direction === "OUTBOUND" && message.metadata && typeof message.metadata === "object" && !Array.isArray(message.metadata) && Array.isArray((message.metadata as Record<string, unknown>).deliveryEvents) && <ol aria-label="Provider delivery history" className="mt-2 space-y-1 text-[10px] opacity-70">{((message.metadata as Record<string, unknown>).deliveryEvents as Array<Record<string, unknown>>).map((event, index) => <li key={index}>{String(event.status ?? "status unavailable").toLowerCase()} · {typeof event.receivedAt === "string" ? new Date(event.receivedAt).toLocaleString() : "timestamp unavailable"} · provider status reconciled</li>)}</ol>}
              </div>
            </div>
          )) : <p className="text-sm text-muted-foreground">No messages recorded.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Reply to customer</CardTitle></CardHeader>
        <CardContent>
          {hasAmbiguousMessage ? <p role="alert" className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">A previous send has an unknown provider outcome. Replies are paused until a signed WhatsApp status event reconciles delivery.</p> : null}
          {conversation.whatsappChannel?.connectionStatus !== "CONNECTED" ? <p className="mb-4 text-sm text-muted-foreground">Reconnect this WhatsApp channel before replying.</p> : null}
          <ManualReplyForm conversationId={conversation.id} canReply={canReply} />
        </CardContent>
      </Card>
    </div>
  );
}
