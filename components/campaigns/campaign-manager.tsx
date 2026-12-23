"use client";

import { useEffect, useState } from "react";
import { Megaphone, Pause, Play, Rocket, XCircle } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Campaign = {
  id: string; name: string; status: string; audience: string; scheduledAt: string | null;
  autoPausedReason: string | null; createdAt: string; _count: { recipients: number };
};
type Template = { id: string; name: string; language: string; category: string; channelId: string; components: unknown };
type Tag = { id: string; name: string; _count: { assignments: number } };
type Report = {
  campaign: Campaign & { templateId: string };
  counts: { total: number; queued: number; sent: number; delivered: number; read: number; failed: number; skipped: number; cancelled: number; replies: number };
  recipients: Array<{ id: string; phone: string; status: string; skipReason: string | null }>;
};

function placeholderCount(template?: Template) {
  if (!template || !Array.isArray(template.components)) return 0;
  const body = template.components.find((c) => c && typeof c === "object" && String((c as { type?: string }).type).toUpperCase() === "BODY") as { text?: string } | undefined;
  const indices = [...(body?.text ?? "").matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
  return indices.length ? Math.max(...indices) : 0;
}

export function CampaignManager({ initialCampaigns, templates, tags }: {
  initialCampaigns: Campaign[]; templates: Template[]; tags: Tag[];
}) {
  const [campaigns, setCampaigns] = useState(initialCampaigns);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{ eligibleCount: number; skippedCount: number } | null>(null);
  const [draft, setDraft] = useState({ name: "", templateId: templates[0]?.id ?? "", audience: "ALL_OPTED_IN", tagId: "", scheduledAt: "", params: "" });

  const selectedTemplate = templates.find((t) => t.id === draft.templateId);
  const paramsNeeded = placeholderCount(selectedTemplate);

  useEffect(() => {
    const query = new URLSearchParams({ audience: draft.audience });
    if (draft.audience === "TAG" && draft.tagId) query.set("tagId", draft.tagId);
    fetch(`/api/campaigns/preview?${query}`).then(async (res) => { if (res.ok) setPreview(await res.json()); }).catch(() => setPreview(null));
  }, [draft.audience, draft.tagId]);

  async function refresh() {
    const res = await fetch("/api/campaigns");
    if (res.ok) setCampaigns((await res.json()).campaigns ?? []);
  }

  async function createAndLaunch(event: React.FormEvent, launch: boolean) {
    event.preventDefault();
    if (!selectedTemplate) { toast.error("Pehle ek approved template select karo."); return; }
    setBusy(true);
    try {
      const res = await fetch("/api/campaigns", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: draft.name.trim(), channelId: selectedTemplate.channelId, templateId: selectedTemplate.id,
          audience: draft.audience, tagId: draft.audience === "TAG" ? draft.tagId || null : null,
          paramMapping: draft.params.split(",").map((v) => v.trim()).filter(Boolean),
          scheduledAt: draft.scheduledAt ? new Date(draft.scheduledAt).toISOString() : null,
        }),
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok) { toast.error(payload?.error || "Campaign create failed."); return; }
      toast.success(launch ? "Campaign created, launching..." : "Campaign draft saved.");
      if (launch) await act(payload.campaign.id, "launch");
      await refresh();
    } finally { setBusy(false); }
  }

  async function act(campaignId: string, action: string) {
    const res = await fetch(`/api/campaigns/${campaignId}/action`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }),
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok) { toast.error(payload?.error || `Action failed: ${action}`); return; }
    toast.success(action === "launch" ? `Queued ${payload.queued}, skipped ${payload.skipped} (no opt-in).` : `Campaign ${action} done.`);
    await refresh();
    if (report?.campaign.id === campaignId) await openReport(campaignId);
  }

  async function openReport(campaignId: string) {
    const res = await fetch(`/api/campaigns/${campaignId}`);
    if (res.ok) setReport(await res.json());
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Megaphone className="h-5 w-5" /> New broadcast campaign</CardTitle>
          <CardDescription>
            Sirf opted-in contacts ko approved template jayega. Params me {"{name}"}, {"{phone}"}, {"{business}"} ya fixed text use karo.
            {preview && <> Audience preview: <strong>{preview.eligibleCount} eligible</strong>, {preview.skippedCount} skipped (no opt-in).</>}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => void createAndLaunch(e, false)}>
            <div className="space-y-1"><Label htmlFor="cmp-name">Campaign name</Label>
              <Input id="cmp-name" required placeholder="Festive offer — Dec" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="cmp-template">Approved template</Label>
              <select id="cmp-template" className="h-10 w-full rounded-xl border border-border bg-white px-3 text-sm" value={draft.templateId} onChange={(e) => setDraft({ ...draft, templateId: e.target.value })}>
                {templates.length === 0 && <option value="">No approved templates</option>}
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.language} · {t.category})</option>)}
              </select></div>
            <div className="space-y-1"><Label htmlFor="cmp-audience">Audience</Label>
              <select id="cmp-audience" className="h-10 w-full rounded-xl border border-border bg-white px-3 text-sm" value={draft.audience} onChange={(e) => setDraft({ ...draft, audience: e.target.value })}>
                <option value="ALL_OPTED_IN">All opted-in contacts</option>
                <option value="TAG">Tag segment (opted-in only)</option>
              </select></div>
            {draft.audience === "TAG" && (
              <div className="space-y-1"><Label htmlFor="cmp-tag">Tag</Label>
                <select id="cmp-tag" className="h-10 w-full rounded-xl border border-border bg-white px-3 text-sm" value={draft.tagId} onChange={(e) => setDraft({ ...draft, tagId: e.target.value })}>
                  <option value="">Select tag</option>
                  {tags.map((tag) => <option key={tag.id} value={tag.id}>{tag.name} ({tag._count.assignments})</option>)}
                </select></div>
            )}
            <div className="space-y-1"><Label htmlFor="cmp-params">Template params (comma separated{paramsNeeded ? `, ${paramsNeeded} chahiye` : ""})</Label>
              <Input id="cmp-params" placeholder="{name}, 20% off" value={draft.params} onChange={(e) => setDraft({ ...draft, params: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="cmp-schedule">Schedule (optional)</Label>
              <Input id="cmp-schedule" type="datetime-local" value={draft.scheduledAt} onChange={(e) => setDraft({ ...draft, scheduledAt: e.target.value })} /></div>
            <div className="flex gap-2 sm:col-span-2">
              <Button type="submit" variant="outline" disabled={busy || !templates.length}>Save draft</Button>
              <Button type="button" disabled={busy || !templates.length} onClick={(e) => void createAndLaunch(e, true)}>
                <Rocket className="mr-2 h-4 w-4" />Create &amp; launch
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Campaigns ({campaigns.length})</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {campaigns.length === 0 && <p className="text-sm text-muted-foreground">Abhi koi campaign nahi hai.</p>}
          {campaigns.map((campaign) => (
            <div key={campaign.id} className="rounded-2xl border border-border/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{campaign.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {campaign.audience} · {campaign._count.recipients} recipients · {new Date(campaign.createdAt).toLocaleString()}
                    {campaign.scheduledAt && <> · scheduled {new Date(campaign.scheduledAt).toLocaleString()}</>}
                  </div>
                  {campaign.autoPausedReason && <div className="mt-1 text-xs text-destructive">{campaign.autoPausedReason}</div>}
                </div>
                <Badge variant={campaign.status === "COMPLETED" ? "success" : campaign.status === "PAUSED" ? "warning" : "info"}>{campaign.status}</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => void openReport(campaign.id)}>Report</Button>
                {["DRAFT", "SCHEDULED"].includes(campaign.status) && (
                  <Button type="button" size="sm" onClick={() => void act(campaign.id, "launch")}><Rocket className="mr-1 h-3.5 w-3.5" />Launch</Button>
                )}
                {["SENDING", "SCHEDULED"].includes(campaign.status) && (
                  <Button type="button" size="sm" variant="outline" onClick={() => void act(campaign.id, "pause")}><Pause className="mr-1 h-3.5 w-3.5" />Pause</Button>
                )}
                {campaign.status === "PAUSED" && (
                  <Button type="button" size="sm" onClick={() => void act(campaign.id, "resume")}><Play className="mr-1 h-3.5 w-3.5" />Resume</Button>
                )}
                {!["COMPLETED", "CANCELLED"].includes(campaign.status) && (
                  <Button type="button" size="sm" variant="outline" onClick={() => { if (window.confirm("Campaign cancel kar dein? Queued messages nahi jayenge.")) void act(campaign.id, "cancel"); }}>
                    <XCircle className="mr-1 h-3.5 w-3.5" />Cancel
                  </Button>
                )}
              </div>
              {report?.campaign.id === campaign.id && (
                <div className="mt-4 rounded-xl bg-secondary/40 p-3 text-sm">
                  <div className="grid grid-cols-3 gap-2 text-center sm:grid-cols-9">
                    {(["total", "queued", "sent", "delivered", "read", "failed", "skipped", "cancelled", "replies"] as const).map((key) => (
                      <div key={key}><div className="text-lg font-semibold">{report.counts[key]}</div><div className="text-[11px] uppercase text-muted-foreground">{key}</div></div>
                    ))}
                  </div>
                  {report.recipients.length > 0 && (
                    <div className="mt-3 max-h-40 overflow-auto text-xs text-muted-foreground">
                      {report.recipients.map((r) => (
                        <div key={r.id} className="flex justify-between border-b border-border/50 py-1">
                          <span>{r.phone}</span><span>{r.status}{r.skipReason ? ` (${r.skipReason})` : ""}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
