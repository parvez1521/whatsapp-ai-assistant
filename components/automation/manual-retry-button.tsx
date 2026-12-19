"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ManualRetryButton({ executionId, eligible, reason }: { executionId: string; eligible: boolean; reason: string | null }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const router = useRouter();
  async function retry() {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(`/api/automations/executions/${encodeURIComponent(executionId)}/retry`, { method: "POST" });
      const data = await response.json() as { error?: string; data?: { status?: string } };
      if (!response.ok) setMessage(data.error ?? "Retry was rejected.");
      else { setMessage(`Retry queued: ${data.data?.status ?? "RUNNING"}.`); router.refresh(); }
    } catch { setMessage("Retry request failed. Check the execution before trying again."); }
    finally { setBusy(false); }
  }
  return <div className="flex flex-wrap items-center gap-2">{eligible ? <><Button size="sm" variant="outline" disabled={busy} onClick={() => void retry()}><RotateCcw className="size-3.5" />{busy ? "Retrying…" : "Retry safely"}</Button><span className="text-[10px] text-slate-400">Completed nodes are skipped; existing outbox sends keep their idempotency key.</span></> : reason && <span className="text-xs text-slate-500">Retry unavailable: {reason}</span>}{message && <span role="status" className="w-full text-xs text-slate-600">{message}</span>}</div>;
}
