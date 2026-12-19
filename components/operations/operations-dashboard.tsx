"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

type Snapshot = { webhook: Array<{ status: string; _count: { _all: number } }>; outbound: Array<{ status: string; _count: { _all: number } }>; delivery: Array<{ deliveryStatus: string; _count: { _all: number } }>; duplicateCount: number; ai: Array<{ status: string; errorCode: string | null; _count: { _all: number } }>; workers: Array<{ workerId: string; status: string; running: boolean; lastSeenAt: string; lastSuccessAt: string | null }>; queueDepth: { webhook: number; outbound: number }; retryable: { webhooks: Array<{ id: string; status: string; attempts: number; lastErrorCode: string | null }>; outbound: Array<{ id: string; status: string; attempts: number; lastErrorCode: string | null }> } };

export function OperationsDashboard() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null); const [message, setMessage] = useState("");
  async function reload() { const response = await fetch("/api/internal/operations", { cache: "no-store" }); if (response.ok) setSnapshot(await response.json()); else setMessage("Unable to load operations status."); }
  useEffect(() => {
    let active = true;
    const load = () => {
      void fetch("/api/internal/operations", { cache: "no-store" })
        .then(async (response) => {
          if (!response.ok) throw new Error("operations_status_unavailable");
          return response.json() as Promise<Snapshot>;
        })
        .then((data) => { if (active) { setSnapshot(data); setMessage(""); } })
        .catch(() => { if (active) setMessage("Unable to load operations status."); });
    };
    load();
    const timer = setInterval(load, 15_000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  async function retry(kind: "webhook" | "outbound", id: string) { const response = await fetch("/api/internal/operations/retry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, id }) }); setMessage(response.ok ? "Job queued for a bounded retry." : (await response.json()).error ?? "Retry was rejected."); await reload(); }
  if (!snapshot) return <Card><CardContent className="p-5">{message || "Loading operations…"}</CardContent></Card>;
  const count = (items: Array<{ status?: string; deliveryStatus?: string; _count: { _all: number } }>, key: string) => items.find((item) => (item.status ?? item.deliveryStatus) === key)?._count._all ?? 0;
  const metrics = [
    ["Webhook pending", String(snapshot.queueDepth.webhook)], ["Webhook processed / failed", `${count(snapshot.webhook, "PROCESSED")} / ${count(snapshot.webhook, "FAILED")}`],
    ["Webhook duplicates", String(snapshot.duplicateCount)], ["Webhook dead-letter", String(count(snapshot.webhook, "DEAD_LETTER"))],
    ["Outbound queued", String(snapshot.queueDepth.outbound)], ["Outbound sent / failed", `${count(snapshot.outbound, "SENT")} / ${count(snapshot.outbound, "FAILED")}`],
    ["Outbound ambiguous", String(count(snapshot.outbound, "AMBIGUOUS"))], ["Outbound delivered", String(count(snapshot.delivery, "DELIVERED"))],
    ["AI provider failures", String(snapshot.ai.filter((item) => item.status === "ERROR").reduce((n, item) => n + item._count._all, 0))],
    ["AI quota / limits", String(snapshot.ai.filter((item) => item.errorCode?.includes("quota") || item.status === "LIMIT_REACHED").reduce((n, item) => n + item._count._all, 0))],
  ];
  return <div className="space-y-6"><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">{metrics.map(([name, value]) => <Card key={name}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{name}</p><p className="mt-1 text-xl font-semibold">{value}</p></CardContent></Card>)}</div><Card><CardContent className="p-5"><h2 className="font-semibold">Worker processes</h2>{snapshot.workers.length ? <ul className="mt-3 space-y-2 text-sm">{snapshot.workers.map((worker) => <li key={worker.workerId}>{worker.running ? "Running" : worker.status} · last seen {new Date(worker.lastSeenAt).toLocaleString()} · last success {worker.lastSuccessAt ? new Date(worker.lastSuccessAt).toLocaleString() : "none"}</li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">No worker heartbeat received yet.</p>}</CardContent></Card><div className="grid gap-5 lg:grid-cols-2"><Card><CardContent className="space-y-3 p-5"><h2 className="font-semibold">Retryable webhook events</h2>{snapshot.retryable.webhooks.length ? snapshot.retryable.webhooks.map((job) => <div key={job.id} className="flex items-center justify-between gap-3 border-t pt-3 text-sm"><span>{job.status} · {job.attempts} attempts · {job.lastErrorCode}</span><Button size="sm" onClick={() => void retry("webhook", job.id)}>Retry</Button></div>) : <p className="text-sm text-muted-foreground">No eligible events.</p>}</CardContent></Card><Card><CardContent className="space-y-3 p-5"><h2 className="font-semibold">Retryable outbound jobs</h2>{snapshot.retryable.outbound.length ? snapshot.retryable.outbound.map((job) => <div key={job.id} className="flex items-center justify-between gap-3 border-t pt-3 text-sm"><span>{job.status} · {job.attempts} attempts · {job.lastErrorCode}</span><Button size="sm" onClick={() => void retry("outbound", job.id)}>Retry</Button></div>) : <p className="text-sm text-muted-foreground">No eligible jobs. Ambiguous jobs are never offered for retry.</p>}</CardContent></Card></div>{message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}</div>;
}
