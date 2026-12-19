"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type ReplyResult = { error?: string; message?: { deliveryStatus: string } };

export function ManualReplyForm({ conversationId, canReply }: { conversationId: string; canReply: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const requestId = useRef<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const content = new FormData(form).get("content");
    if (typeof content !== "string" || !content.trim()) return;
    requestId.current ??= crypto.randomUUID();
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(`/api/conversations/${conversationId}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clientRequestId: requestId.current, content }),
      });
      const result = (await response.json()) as ReplyResult;
      if (!response.ok) {
        setNotice(result.error ?? "The reply could not be sent.");
        requestId.current = null;
        return;
      }
      const status = result.message?.deliveryStatus ?? "PENDING";
      setNotice(status === "SENT" ? "Accepted by Meta. Delivery status will update here." : status === "FAILED" ? "Meta did not accept this reply. Review the channel and try a new reply." : "Reply saved with delivery unconfirmed. Do not resend it; wait for a status update.");
      requestId.current = null;
      form.reset();
      router.refresh();
    } catch {
      setNotice("The request outcome is unknown. Submit again to safely check the same request without sending it twice.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-3" onSubmit={submit}>
      <Textarea name="content" aria-label="Reply to customer" maxLength={4096} placeholder="Write a WhatsApp reply…" disabled={!canReply || busy} required />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-xs text-muted-foreground">Manual replies use this conversation’s channel. Free-form replies are limited to 24 hours after the customer’s latest message.</p>
        <Button type="submit" disabled={!canReply || busy}>{busy ? "Sending…" : "Send reply"}</Button>
      </div>
      {notice ? <p aria-live="polite" className="text-sm text-muted-foreground">{notice}</p> : null}
    </form>
  );
}
