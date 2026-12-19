"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Select } from "@/components/ui/select";

export function ConversationAssignmentForm({
  conversationId,
  assignedToUserId,
  agents,
}: {
  conversationId: string;
  assignedToUserId: string | null;
  agents: Array<{ id: string; name: string | null; email: string }>;
}) {
  const router = useRouter();
  const [value, setValue] = useState(assignedToUserId ?? "");
  const [busy, setBusy] = useState(false);

  async function assign(nextUserId: string) {
    setBusy(true);
    try {
      const response = await fetch(`/api/conversations/${conversationId}/assignment`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignedToUserId: nextUserId || null }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Unable to assign conversation.");
      setValue(nextUserId);
      router.refresh();
      toast.success(nextUserId ? "Conversation assigned." : "Assignment cleared.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to assign conversation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Select aria-label="Assign conversation" value={value} disabled={busy} onChange={(event) => void assign(event.target.value)}>
      <option value="">Unassigned</option>
      {agents.map((agent) => (
        <option key={agent.id} value={agent.id}>{agent.name || agent.email}</option>
      ))}
    </Select>
  );
}
