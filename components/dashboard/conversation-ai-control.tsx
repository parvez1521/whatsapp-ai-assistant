"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";

export function ConversationAIControl({ conversationId, initiallyPaused }: { conversationId: string; initiallyPaused: boolean }) {
  const [paused, setPaused] = useState(initiallyPaused);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/conversations/${conversationId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ autoReplyPaused: !paused }),
      });
      if (!response.ok) {
        const result = await response.json() as { error?: string };
        throw new Error(result.error || "Could not update AI pause state.");
      }
      setPaused((current) => !current);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update AI pause state.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className="text-sm text-muted-foreground">{paused ? "AI paused for this conversation" : "AI replies enabled for this conversation"}</span>
      <Button disabled={busy} onClick={() => void toggle()} size="sm" type="button" variant="outline">{busy ? "Saving…" : paused ? "Resume AI replies" : "Pause AI replies"}</Button>
      {error ? <p className="w-full text-sm text-destructive" role="alert">{error}</p> : null}
    </div>
  );
}
