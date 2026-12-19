"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

type Item = { id: string; title: string; body: string; href: string; type: string; readAt: string | null; createdAt: string };
export function NotificationInbox({ initialItems, initialUnreadCount }: { initialItems: Item[]; initialUnreadCount: number }) {
  const [items, setItems] = useState(initialItems);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  async function mark(ids?: string[]) {
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/notifications", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(ids ? { ids } : { all: true }) });
      if (!response.ok) throw new Error("Could not update notification status. Try again.");
      const updatedAt = new Date().toISOString();
      const next = items.map((item) => (!ids || ids.includes(item.id)) ? { ...item, readAt: item.readAt ?? updatedAt } : item);
      setItems(next);
      setUnreadCount(next.filter((item) => !item.readAt).length);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update notification status. Try again.");
    } finally { setBusy(false); }
  }
  return <div className="space-y-4">
    <div className="flex items-center justify-between gap-3"><p className="text-sm text-muted-foreground" role="status" aria-live="polite">{unreadCount} unread</p><Button variant="outline" size="sm" onClick={() => void mark()} disabled={!unreadCount || busy}><CheckCheck className="size-4" /> {busy ? "Updating…" : "Mark all read"}</Button></div>
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    {items.length ? <div className="divide-y rounded-2xl border bg-white">{items.map((item) => <div key={item.id} className={`flex flex-wrap items-start justify-between gap-3 p-4 ${item.readAt ? "" : "bg-teal-50/50"}`}><div className="flex min-w-0 gap-3"><Bell className="mt-1 size-4 shrink-0 text-primary" /><div className="min-w-0"><p className="font-medium">{item.title}</p><p className="mt-1 text-sm text-muted-foreground">{item.body}</p><time className="mt-2 block text-xs text-muted-foreground" dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time><Link className="mt-2 inline-block text-sm font-medium text-primary hover:underline" href={item.href} onClick={() => { if (!item.readAt) void mark([item.id]); }}>Open related conversation</Link></div></div>{!item.readAt && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void mark([item.id])}>Mark read</Button>}</div>)}</div> : <div className="rounded-2xl border bg-white px-6 py-14 text-center"><Bell className="mx-auto size-7 text-slate-400" /><h2 className="mt-3 font-semibold">You’re all caught up</h2><p className="mt-1 text-sm text-muted-foreground">Team updates will appear here.</p></div>}
  </div>;
}
