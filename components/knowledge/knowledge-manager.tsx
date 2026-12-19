"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";

type Document = { id: string; title: string; category: string | null; sourceType: string; status: string; enabled: boolean; content: string; processingError: string | null };

export function KnowledgeManager({ initialDocuments }: { initialDocuments: Document[] }) {
  const [documents, setDocuments] = useState(initialDocuments);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [sourceType, setSourceType] = useState("TEXT");
  const [content, setContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function createEntry(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    const response = await fetch("/api/knowledge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, category: category || null, sourceType, content, enabled: true }) });
    const payload = await response.json();
    if (response.ok) { setDocuments((items) => [payload, ...items]); setTitle(""); setCategory(""); setContent(""); setMessage("Knowledge entry saved."); }
    else setMessage(payload.error ?? "Unable to save entry.");
    setBusy(false);
  }

  async function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return;
    const form = new FormData(); form.set("file", file);
    setBusy(true); setMessage("");
    const response = await fetch("/api/knowledge/upload", { method: "POST", body: form }); const payload = await response.json();
    if (response.ok) { setDocuments((items) => [payload, ...items]); setMessage("File processed and saved."); }
    else setMessage(payload.error ?? "Unable to process file.");
    event.target.value = ""; setBusy(false);
  }

  async function update(id: string, body: Record<string, unknown>) {
    const response = await fetch(`/api/knowledge/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) { setMessage("Unable to update this source."); return; }
    const payload = await response.json(); setDocuments((items) => items.map((item) => item.id === id ? payload : item));
  }

  async function remove(id: string) {
    const response = await fetch(`/api/knowledge/${id}`, { method: "DELETE" });
    if (response.ok) setDocuments((items) => items.filter((item) => item.id !== id)); else setMessage("Unable to delete this source.");
  }

  async function saveEdits(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await update(id, { title: String(form.get("title") ?? ""), category: String(form.get("category") ?? "") || null, content: String(form.get("content") ?? "") });
    setMessage("Knowledge source updated.");
  }

  return <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
    <Card><CardContent className="space-y-5 p-6">
      <div><h2 className="text-lg font-semibold">Add business information</h2><p className="text-sm text-muted-foreground">Only the current business can retrieve these entries.</p></div>
      <form className="space-y-3" onSubmit={createEntry}>
        <Input aria-label="Title" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} />
        <div className="grid gap-3 sm:grid-cols-2"><Input aria-label="Category" placeholder="Category (optional)" value={category} onChange={(e) => setCategory(e.target.value)} maxLength={80} />
          <select aria-label="Content type" className="h-11 rounded-xl border border-border bg-background px-3 text-sm" value={sourceType} onChange={(e) => setSourceType(e.target.value)}>{["TEXT", "BUSINESS_INFO", "SERVICE", "PRODUCT", "PRICING", "POLICY", "HOURS"].map((type) => <option key={type} value={type}>{type.replaceAll("_", " ")}</option>)}</select></div>
        <Textarea aria-label="Business information" placeholder="Write accurate details the assistant can use..." value={content} onChange={(e) => setContent(e.target.value)} required maxLength={100000} />
        <Button disabled={busy}>{busy ? "Saving…" : "Save information"}</Button>
      </form>
      <div className="border-t pt-4"><label className="text-sm font-medium" htmlFor="knowledge-file">Upload PDF, Markdown, or TXT</label><Input id="knowledge-file" className="mt-2" type="file" accept=".pdf,.md,.markdown,.txt,application/pdf,text/plain,text/markdown" onChange={upload} disabled={busy} /><p className="mt-1 text-xs text-muted-foreground">PDF text extraction only; scanned PDFs are not OCR processed.</p></div>
      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
    </CardContent></Card>
    <div className="space-y-3"><h2 className="text-lg font-semibold">Business sources ({documents.length})</h2>
      {documents.length === 0 && <Card><CardContent className="p-6 text-sm text-muted-foreground">No extra sources yet. Existing FAQs are still available to the assistant.</CardContent></Card>}
      {documents.map((item) => <Card key={item.id}><CardContent className="space-y-3 p-5"><div className="flex items-start justify-between gap-3"><div><h3 className="font-semibold">{item.title}</h3><p className="text-xs text-muted-foreground">{item.sourceType.replaceAll("_", " ")}{item.category ? ` · ${item.category}` : ""} · {item.status}</p></div><label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={item.enabled} onChange={(e) => void update(item.id, { enabled: e.target.checked })} />Enabled</label></div><details><summary className="cursor-pointer text-sm text-primary">Preview extracted content</summary><p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{item.content}{item.content.length >= 500 ? "…" : ""}</p></details><details><summary className="cursor-pointer text-sm text-primary">Edit source</summary><form className="mt-3 space-y-2" onSubmit={(event) => void saveEdits(event, item.id)}><Input name="title" aria-label="Edit title" defaultValue={item.title} required maxLength={160} /><Input name="category" aria-label="Edit category" defaultValue={item.category ?? ""} maxLength={80} /><Textarea name="content" aria-label="Edit content" defaultValue={item.content} required maxLength={100000} /><Button size="sm">Save changes</Button></form></details>{item.processingError && <p className="text-xs text-destructive">{item.processingError}</p>}<div className="flex justify-end gap-2"><Button variant="destructive" size="sm" onClick={() => void remove(item.id)}>Delete</Button></div></CardContent></Card>)}
    </div>
  </div>;
}
