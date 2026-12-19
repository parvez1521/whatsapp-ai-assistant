"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

type Holiday = { id: string; date: string; name: string; description: string | null; isClosedAllDay: boolean; openTime: string | null; closeTime: string | null; recursAnnually: boolean; isActive: boolean };
type Form = Omit<Holiday, "id">;
const empty: Form = { date: "", name: "", description: "", isClosedAllDay: true, openTime: "", closeTime: "", recursAnnually: false, isActive: true };

export function BusinessHolidayManager({ initialHolidays }: { initialHolidays: Holiday[] }) {
  const [holidays, setHolidays] = useState(initialHolidays.map((item) => ({ ...item, date: item.date.slice(0, 10) })));
  const [form, setForm] = useState<Form>(empty);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function edit(item: Holiday) {
    setEditingId(item.id);
    setForm({ date: item.date.slice(0, 10), name: item.name, description: item.description ?? "", isClosedAllDay: item.isClosedAllDay, openTime: item.openTime ?? "", closeTime: item.closeTime ?? "", recursAnnually: item.recursAnnually, isActive: item.isActive });
    setError(""); setMessage("");
  }
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(editingId ? `/api/businesses/holidays/${editingId}` : "/api/businesses/holidays", { method: editingId ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Holiday could not be saved.");
      const holiday = { ...body, date: String(body.date).slice(0, 10) } as Holiday;
      setHolidays((current) => editingId ? current.map((item) => item.id === editingId ? holiday : item) : [...current, holiday].sort((a, b) => a.date.localeCompare(b.date)));
      setForm(empty); setEditingId(null); setMessage("Holiday schedule saved.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Holiday could not be saved."); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch(`/api/businesses/holidays/${id}`, { method: "DELETE" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Holiday could not be removed.");
      setHolidays((current) => current.filter((item) => item.id !== id));
      if (editingId === id) { setEditingId(null); setForm(empty); }
      setMessage("Holiday removed.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Holiday could not be removed."); }
    finally { setBusy(false); }
  }

  return <div className="grid gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(330px,.9fr)]">
    <section className="space-y-3">
      <div><h2 className="text-lg font-semibold">Upcoming and saved holidays</h2><p className="mt-1 text-sm text-muted-foreground">Holiday dates are interpreted in your business timezone. Annual dates repeat each year.</p></div>
      {holidays.length ? <ul className="divide-y rounded-2xl border bg-white">{holidays.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0"><p className="font-medium">{item.name}<span className={`ml-2 rounded-full px-2 py-1 text-[10px] ${item.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{item.isActive ? "Active" : "Inactive"}</span></p><p className="mt-1 text-xs text-muted-foreground">{item.recursAnnually ? `Every ${new Date(`${item.date}T00:00:00`).toLocaleDateString(undefined, { month: "long", day: "numeric" })}` : new Date(`${item.date}T00:00:00`).toLocaleDateString()} · {item.isClosedAllDay ? "Closed all day" : `${item.openTime}–${item.closeTime}`}</p>{item.description && <p className="mt-1 text-xs text-muted-foreground">{item.description}</p>}</div>
        <div className="flex gap-2"><Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => edit(item)}>Edit</Button><Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => void remove(item.id)}>Remove</Button></div>
      </li>)}</ul> : <div className="rounded-2xl border border-dashed bg-white p-8 text-center text-sm text-muted-foreground">No holidays saved yet.</div>}
    </section>
    <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-white p-5">
      <div><h2 className="text-lg font-semibold">{editingId ? "Edit holiday" : "Add a holiday"}</h2><p className="mt-1 text-sm text-muted-foreground">Add a full-day closure or custom opening hours.</p></div>
      <label className="block space-y-1 text-sm"><span className="font-medium">Date</span><input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="h-10 w-full rounded-lg border px-3" /></label>
      <label className="block space-y-1 text-sm"><span className="font-medium">Holiday name</span><input required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="h-10 w-full rounded-lg border px-3" /></label>
      <label className="block space-y-1 text-sm"><span className="font-medium">Description (optional)</span><textarea maxLength={500} value={form.description ?? ""} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} className="w-full rounded-lg border px-3 py-2" /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isClosedAllDay} onChange={(e) => setForm({ ...form, isClosedAllDay: e.target.checked })} />Closed all day</label>
      {!form.isClosedAllDay && <div className="grid grid-cols-2 gap-3"><label className="space-y-1 text-sm"><span className="font-medium">Opens</span><input required type="time" value={form.openTime ?? ""} onChange={(e) => setForm({ ...form, openTime: e.target.value })} className="h-10 w-full rounded-lg border px-3" /></label><label className="space-y-1 text-sm"><span className="font-medium">Closes</span><input required type="time" value={form.closeTime ?? ""} onChange={(e) => setForm({ ...form, closeTime: e.target.value })} className="h-10 w-full rounded-lg border px-3" /></label></div>}
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.recursAnnually} onChange={(e) => setForm({ ...form, recursAnnually: e.target.checked })} />Repeat every year</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />Active</label>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}{message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
      <div className="flex flex-wrap gap-2"><Button disabled={busy} type="submit">{busy ? "Saving…" : editingId ? "Save changes" : "Add holiday"}</Button>{editingId && <Button type="button" variant="outline" disabled={busy} onClick={() => { setEditingId(null); setForm(empty); }}>Cancel edit</Button>}</div>
    </form>
  </div>;
}
