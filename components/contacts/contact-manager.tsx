"use client";

import { useState } from "react";
import Link from "next/link";
import { ContactRound, Download, Plus, Search, Tag, Trash2, Upload } from "lucide-react";

type ContactRow = {
  id: string; name: string | null; phone: string; createdAt: Date; updatedAt: Date;
  tags: Array<{ id: string; name: string; color: string }>;
  latestConversation: { id: string; status: string; lastMessageAt: Date } | null;
};
type TagRow = { id: string; name: string; color: string; _count: { assignments: number } };

export function ContactManager({ initialContacts, initialTags, canManageTags }: { initialContacts: ContactRow[]; initialTags: TagRow[]; canManageTags: boolean }) {
  const [contacts, setContacts] = useState(initialContacts);
  const [tags, setTags] = useState(initialTags);
  const [search, setSearch] = useState("");
  const [filterTagId, setFilterTagId] = useState("");
  const [newTagName, setNewTagName] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh(nextSearch = search, nextTagId = filterTagId) {
    const query = new URLSearchParams();
    if (nextSearch.trim()) query.set("q", nextSearch.trim());
    if (nextTagId) query.set("tagId", nextTagId);
    const response = await fetch(`/api/contacts?${query.toString()}`);
    if (!response.ok) throw new Error("Could not load contacts.");
    setContacts((await response.json()).contacts);
  }

  async function importCsv(file: File) {
    setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/contacts/import", { method: "POST", headers: { "content-type": "text/csv" }, body: await file.text() });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Import failed.");
      setNotice(`Imported ${body.imported} contacts, skipped ${body.skippedDuplicates} duplicates, ${body.invalid} invalid rows.`);
      await refresh();
    } catch (error) { setNotice(error instanceof Error ? error.message : "Import failed."); }
    finally { setBusy(false); }
  }

  async function createTag(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setNotice("");
    try {
      const response = await fetch("/api/contact-tags", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: newTagName, color: "#0f766e" }) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not create tag.");
      setTags((old) => [...old, { ...body, _count: { assignments: 0 } }].sort((a, b) => a.name.localeCompare(b.name)));
      setNewTagName(""); setNotice("Tag created.");
    } catch (error) { setNotice(error instanceof Error ? error.message : "Could not create tag."); }
    finally { setBusy(false); }
  }

  async function renameTag(tag: TagRow, name: string) {
    const response = await fetch(`/api/contact-tags/${tag.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
    const body = await response.json();
    if (!response.ok) throw new Error(body.error ?? "Could not rename tag.");
    setTags((old) => old.map((item) => item.id === tag.id ? { ...item, ...body } : item).sort((a, b) => a.name.localeCompare(b.name)));
    await refresh();
  }

  async function deleteTag(tag: TagRow) {
    if (!window.confirm(`Delete “${tag.name}” and remove it from all contacts?`)) return;
    const response = await fetch(`/api/contact-tags/${tag.id}`, { method: "DELETE" });
    const body = await response.json();
    if (!response.ok) { setNotice(body.error ?? "Could not delete tag."); return; }
    setTags((old) => old.filter((item) => item.id !== tag.id));
    if (filterTagId === tag.id) { setFilterTagId(""); await refresh(search, ""); }
    else await refresh();
  }

  async function changeTag(contact: ContactRow, tagId: string, add: boolean) {
    if (!tagId) return;
    const response = await fetch(`/api/contacts/${contact.id}/tags`, { method: add ? "POST" : "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ tagId }) });
    const body = await response.json();
    if (!response.ok) { setNotice(body.error ?? "Could not change contact tags."); return; }
    await refresh();
  }

  return <div className="space-y-5">
    <div className="flex flex-wrap items-end gap-3 rounded-2xl border bg-white p-4">
      <form className="flex min-w-56 flex-1 gap-2" onSubmit={(event) => { event.preventDefault(); void refresh().catch((error) => setNotice(error.message)); }}>
        <label className="sr-only" htmlFor="contact-search">Search contacts</label>
        <input id="contact-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or phone" className="h-10 min-w-0 flex-1 rounded-md border px-3 text-sm" />
        <button className="grid size-10 place-items-center rounded-md bg-primary text-primary-foreground" aria-label="Search contacts"><Search className="size-4" /></button>
      </form>
      <label className="grid gap-1 text-xs font-medium text-muted-foreground">Filter by tag
        <select value={filterTagId} onChange={(event) => { setFilterTagId(event.target.value); void refresh(search, event.target.value).catch((error) => setNotice(error.message)); }} className="h-10 min-w-40 rounded-md border bg-white px-3 text-sm text-foreground">
          <option value="">All contacts</option>{tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
        </select>
      </label>
      <div className="flex gap-2">
        <a href={`/api/contacts/export${filterTagId ? `?tagId=${filterTagId}` : ""}`} className="inline-flex h-10 items-center gap-2 rounded-md border px-3 text-sm font-medium"><Download className="size-4" />Export CSV</a>
        {canManageTags && <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm font-medium"><Upload className="size-4" />Import CSV<input type="file" accept=".csv,text/csv" className="sr-only" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void importCsv(file); event.target.value = ""; }} /></label>}
      </div>
    </div>
    {tags.length > 0 && <p className="text-xs text-muted-foreground">Segments: {tags.map((tag) => `${tag.name} (${tag._count.assignments})`).join(" · ")}</p>}

    {canManageTags && <section className="rounded-2xl border bg-white p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Tag className="size-4 text-primary" /> Manage business tags</div>
      <form onSubmit={createTag} className="mb-4 flex gap-2"><input value={newTagName} onChange={(event) => setNewTagName(event.target.value)} maxLength={48} placeholder="Add a tag" className="h-10 min-w-0 flex-1 rounded-md border px-3 text-sm" /><button disabled={busy || !newTagName.trim()} className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground disabled:opacity-50"><Plus className="size-4" />Add</button></form>
      <div className="flex flex-wrap gap-2">{tags.map((tag) => <div key={tag.id} className="flex items-center gap-1 rounded-full border px-2 py-1"><span className="size-2 rounded-full" style={{ backgroundColor: tag.color }} /><input aria-label={`Rename ${tag.name}`} defaultValue={tag.name} maxLength={48} onBlur={(event) => { if (event.target.value.trim() && event.target.value.trim() !== tag.name) void renameTag(tag, event.target.value.trim()).catch((error) => setNotice(error.message)); }} className="w-28 bg-transparent text-xs outline-none" /><span className="text-[10px] text-muted-foreground">{tag._count.assignments}</span><button onClick={() => void deleteTag(tag)} aria-label={`Delete ${tag.name}`} className="rounded p-1 text-muted-foreground hover:bg-red-50 hover:text-red-700"><Trash2 className="size-3" /></button></div>)}</div>
    </section>}

    {notice && <p role="status" className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">{notice}</p>}
    {!contacts.length ? <div className="rounded-2xl border bg-white p-10 text-center"><ContactRound className="mx-auto size-8 text-slate-400" /><h2 className="mt-3 font-semibold">No contacts match</h2><p className="mt-1 text-sm text-muted-foreground">Contacts are created automatically when a customer messages your WhatsApp channel.</p></div> :
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{contacts.map((contact) => <article key={contact.id} className="rounded-2xl border bg-white p-4">
        <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h2 className="truncate font-semibold">{contact.name || "Unknown customer"}</h2><p className="text-sm text-muted-foreground">{contact.phone}</p></div>{contact.latestConversation && <Link className="shrink-0 text-xs text-primary underline" href={`/conversations/${contact.latestConversation.id}`}>Open chat</Link>}</div>
        <div className="mt-3 flex min-h-7 flex-wrap gap-1.5">{contact.tags.map((tag) => <button key={tag.id} type="button" onClick={() => void changeTag(contact, tag.id, false)} title="Remove tag" className="rounded-full px-2 py-1 text-[11px] font-medium" style={{ backgroundColor: `${tag.color}18`, color: tag.color }}>{tag.name} ×</button>)}{!contact.tags.length && <span className="text-xs text-muted-foreground">No tags</span>}</div>
        {tags.length > 0 && <select aria-label={`Add tag to ${contact.name || contact.phone}`} value="" onChange={(event) => void changeTag(contact, event.target.value, true)} className="mt-3 h-9 w-full rounded-md border bg-white px-2 text-xs"><option value="">Add a tag…</option>{tags.filter((tag) => !contact.tags.some((current) => current.id === tag.id)).map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select>}
      </article>)}</div>}
  </div>;
}
