"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Select } from "@/components/ui/select";
import type { ConversationListItem } from "@/types/domain";

export function ConversationStatusForm({
  conversationId,
  status,
}: {
  conversationId: string;
  status: ConversationListItem["status"];
}) {
  const router = useRouter();
  const [value, setValue] = useState(status);
  const [busy, setBusy] = useState(false);

  async function updateStatus(nextStatus: ConversationListItem["status"]) {
    setBusy(true);
    try {
      const response = await fetch(`/api/conversations/${conversationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Unable to update conversation.");
      setValue(nextStatus);
      router.refresh();
      toast.success("Conversation updated.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to update conversation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Select
      aria-label="Conversation status"
      value={value}
      disabled={busy}
      onChange={(event) => void updateStatus(event.target.value as ConversationListItem["status"])}
    >
      <option value="OPEN">Open</option>
      <option value="NEEDS_HUMAN">Needs human</option>
      <option value="CLOSED">Closed</option>
    </Select>
  );
}
