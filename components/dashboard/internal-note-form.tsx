"use client";

import { useState } from "react";
import { StickyNote } from "lucide-react";

type Note = { id: string; content: string; source: "USER" | "AUTOMATION"; createdAt: Date; author: { name: string | null; email: string } | null };

export function InternalNoteForm({ conversationId, initialNotes }: { conversationId: string; initialNotes: Note[] }) {
  const [notes, setNotes] = useState(initialNotes);
  const [content, setContent] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!content.trim()) return;
    setBusy(true); setNotice("");
    try {
      const response = await fetch(`/api/conversations/${conversationId}/notes`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ clientRequestId: crypto.randomUUID(), content }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save internal note.");
      setNotes((old) => [...old, { ...body.note, source: "USER", author: { name: "You", email: "" } }]);
      setContent(""); setNotice("Private note saved.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not save internal note."); }
    finally { setBusy(false); }
  }

  return <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5">
    <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-amber-950"><StickyNote className="size-4" /> Internal notes <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium">Team only</span></div>
    <div className="mb-4 space-y-2">{notes.length ? notes.map((note) => <article key={note.id} className="rounded-xl border border-amber-100 bg-white p-3"><p className="whitespace-pre-wrap text-sm text-slate-800">{note.content}</p><p className="mt-2 text-[11px] text-slate-500">{note.source === "AUTOMATION" ? "Automation" : note.author?.name || note.author?.email || "Team member"} · {new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(note.createdAt))}</p></article>) : <p className="text-xs text-amber-900/70">Notes stay in this team workspace and are never added to customer messages or AI conversation context.</p>}</div>
    <form onSubmit={submit} className="space-y-2"><label className="sr-only" htmlFor="internal-note-content">Internal note</label><textarea id="internal-note-content" value={content} onChange={(event) => setContent(event.target.value)} maxLength={2000} rows={3} placeholder="Add a private note for your team…" className="w-full rounded-xl border border-amber-200 bg-white p-3 text-sm" /><div className="flex items-center justify-between gap-3"><p role="status" className="text-xs text-amber-900/80">{notice}</p><button disabled={busy || !content.trim()} className="rounded-lg bg-amber-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">{busy ? "Saving…" : "Save note"}</button></div></form>
  </section>;
}
