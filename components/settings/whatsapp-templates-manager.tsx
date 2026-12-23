"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, AlertTriangle } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ChannelSummary = {
  id: string;
  displayName: string | null;
  phoneNumberId: string;
  whatsappBusinessAccountId: string | null;
  connectionStatus: string;
};

type TemplateComponent = {
  type?: string;
  format?: string;
  text?: string;
  buttons?: Array<{ type?: string; text?: string; url?: string }>;
};

export type TemplateCatalogItem = {
  id: string;
  channelId: string;
  name: string;
  language: string;
  category: string;
  status: "APPROVED" | "PENDING" | "REJECTED" | "PAUSED" | "DISABLED" | "MISSING";
  components: TemplateComponent[];
  rejectionReason: string | null;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
};

function statusVariant(status: TemplateCatalogItem["status"]): "success" | "warning" | "info" | "default" {
  if (status === "APPROVED") return "success";
  if (status === "PENDING") return "info";
  if (status === "PAUSED") return "warning";
  return "default";
}

function renderBodyPreview(text: string | undefined, params: string[]) {
  if (!text) return "";
  return text.replace(/\{\{(\d+)\}\}/g, (_, idx) => {
    const val = params[Number(idx) - 1];
    return val?.trim() ? val : `{{${idx}}}`;
  });
}

export function WhatsAppTemplatesManager({
  channels,
  initialTemplates,
}: {
  channels: ChannelSummary[];
  initialTemplates: TemplateCatalogItem[];
}) {
  const router = useRouter();
  const [templates, setTemplates] = useState<TemplateCatalogItem[]>(initialTemplates);
  const [selectedChannelId, setSelectedChannelId] = useState(channels[0]?.id ?? "");
  const [selectedTemplateId, setSelectedTemplateId] = useState(initialTemplates[0]?.id ?? "");
  const [syncing, setSyncing] = useState(false);
  const [previewParams, setPreviewParams] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: "", category: "UTILITY", language: "en_US", bodyText: "", footerText: "", examples: "" });

  const selectedTemplate = templates.find((t) => t.id === selectedTemplateId) ?? templates[0] ?? null;

  async function handleSync() {
    if (!selectedChannelId) {
      toast.error("Select a WhatsApp channel to sync.");
      return;
    }
    setSyncing(true);
    try {
      const response = await fetch("/api/settings/whatsapp/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId: selectedChannelId }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(payload?.error || "Template sync failed.");
        return;
      }
      const listRes = await fetch("/api/settings/whatsapp/templates");
      if (listRes.ok) {
        const listPayload = await listRes.json();
        setTemplates(listPayload.templates ?? []);
        if (listPayload.templates?.[0] && !selectedTemplateId) {
          setSelectedTemplateId(listPayload.templates[0].id);
        }
      }
      toast.success(`Synced ${payload.syncedCount} template(s).`);
      router.refresh();
    } finally {
      setSyncing(false);
    }
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedChannelId) { toast.error("Select a WhatsApp channel first."); return; }
    setCreating(true);
    try {
      const response = await fetch("/api/settings/whatsapp/templates/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: selectedChannelId,
          name: draft.name.trim(),
          category: draft.category,
          language: draft.language.trim(),
          bodyText: draft.bodyText.trim(),
          footerText: draft.footerText.trim() || undefined,
          examples: draft.examples.split(",").map((v) => v.trim()).filter(Boolean),
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) { toast.error(payload?.error || "Template creation failed."); return; }
      toast.success(`Template submitted to Meta (${payload.status}). Approval usually takes minutes to a day.`);
      setDraft({ name: "", category: "UTILITY", language: "en_US", bodyText: "", footerText: "", examples: "" });
      await handleSync();
    } finally { setCreating(false); }
  }

  const bodyComp = selectedTemplate?.components.find((c) => c.type?.toUpperCase() === "BODY");
  const placeholderMatches = bodyComp?.text ? [...bodyComp.text.matchAll(/\{\{(\d+)\}\}/g)] : [];
  const placeholderCount = new Set(placeholderMatches.map((m) => Number(m[1]))).size;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Sync from Meta WABA</CardTitle>
          <CardDescription>
            Templates are never marked APPROVED locally without a verified WABA sync. Only APPROVED templates can be sent to opted-in contacts.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <select
            aria-label="WhatsApp channel"
            className="h-10 rounded-xl border border-border bg-white px-3 text-sm sm:w-72"
            value={selectedChannelId}
            onChange={(e) => setSelectedChannelId(e.target.value)}
          >
            {channels.length === 0 ? (
              <option value="">No channels connected</option>
            ) : (
              channels.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.displayName || ch.phoneNumberId} ({ch.connectionStatus})
                </option>
              ))
            )}
          </select>
          <Button type="button" onClick={handleSync} disabled={syncing || !selectedChannelId}>
            <RefreshCw className={`mr-2 h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing..." : "Sync templates"}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Create a new template</CardTitle>
          <CardDescription>
            Submitted to Meta for approval on the selected channel. Use {"{{1}}"}, {"{{2}}"} placeholders in the body and give one example per placeholder.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="tpl-name">Name (lowercase_with_underscores)</Label>
              <Input id="tpl-name" required pattern="[a-z0-9_]+" placeholder="appointment_reminder_v2" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label htmlFor="tpl-category">Category</Label>
                <select id="tpl-category" className="h-10 w-full rounded-xl border border-border bg-white px-3 text-sm" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>
                  <option value="UTILITY">UTILITY</option><option value="MARKETING">MARKETING</option><option value="AUTHENTICATION">AUTHENTICATION</option>
                </select></div>
              <div className="space-y-1"><Label htmlFor="tpl-language">Language</Label>
                <Input id="tpl-language" required placeholder="en_US" value={draft.language} onChange={(e) => setDraft({ ...draft, language: e.target.value })} /></div>
            </div>
            <div className="space-y-1 sm:col-span-2"><Label htmlFor="tpl-body">Body</Label>
              <textarea id="tpl-body" required maxLength={1024} rows={3} className="w-full rounded-xl border border-border bg-white px-3 py-2 text-sm" placeholder="Hi {{1}}, aapka {{2}} appointment {{3}} ko hai." value={draft.bodyText} onChange={(e) => setDraft({ ...draft, bodyText: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="tpl-examples">Examples (comma separated, one per placeholder)</Label>
              <Input id="tpl-examples" placeholder="Rahul, Haircut, kal 6 baje" value={draft.examples} onChange={(e) => setDraft({ ...draft, examples: e.target.value })} /></div>
            <div className="space-y-1"><Label htmlFor="tpl-footer">Footer (optional)</Label>
              <Input id="tpl-footer" maxLength={60} placeholder="Reply STOP to opt out" value={draft.footerText} onChange={(e) => setDraft({ ...draft, footerText: e.target.value })} /></div>
            <div className="sm:col-span-2"><Button type="submit" disabled={creating || !selectedChannelId}>{creating ? "Submitting..." : "Submit to Meta"}</Button></div>
          </form>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Template catalog ({templates.length})</CardTitle>
            <CardDescription>
              Select a template to inspect its components and preview parameter rendering.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {templates.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No templates synced yet. Connect a WABA channel and click Sync templates.
              </p>
            ) : (
              templates.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setSelectedTemplateId(tpl.id);
                    setPreviewParams([]);
                  }}
                  className={`w-full rounded-2xl border p-4 text-left transition-colors ${
                    selectedTemplate?.id === tpl.id
                      ? "border-primary bg-primary/5"
                      : "border-border/70 hover:bg-secondary/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0 font-semibold break-all">{tpl.name}</div>
                    <Badge variant={statusVariant(tpl.status)}>{tpl.status}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {tpl.language} · {tpl.category}
                    {tpl.lastSyncedAt
                      ? ` · Synced ${new Date(tpl.lastSyncedAt).toLocaleString()}`
                      : " · Not synced"}
                  </div>
                  {tpl.lastSyncError && (
                    <div className="mt-2 flex items-center gap-1.5 text-xs text-destructive">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>{tpl.lastSyncError}</span>
                    </div>
                  )}
                  {tpl.rejectionReason && (
                    <div className="mt-1 text-xs text-destructive">
                      Rejection reason: {tpl.rejectionReason}
                    </div>
                  )}
                </button>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Template detail &amp; preview</CardTitle>
            <CardDescription>
              Inspect Meta components and test parameter values before using in workflows.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {!selectedTemplate ? (
              <p className="text-sm text-muted-foreground">Select a template from the catalog.</p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/70 p-3">
                  <div>
                    <div className="font-semibold break-all">{selectedTemplate.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {selectedTemplate.language} · {selectedTemplate.category}
                    </div>
                  </div>
                  <Badge variant={statusVariant(selectedTemplate.status)}>{selectedTemplate.status}</Badge>
                </div>

                <div className="space-y-2">
                  {selectedTemplate.components.map((comp, idx) => (
                    <div key={idx} className="rounded-2xl border border-border/70 p-3 text-sm">
                      <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        {comp.type} {comp.format ? `(${comp.format})` : ""}
                      </div>
                      {comp.text && <p className="mt-1 whitespace-pre-wrap">{comp.text}</p>}
                      {comp.buttons && comp.buttons.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {comp.buttons.map((btn, bIdx) => (
                            <Badge key={bIdx} variant="default">
                              {btn.type}: {btn.text}
                            </Badge>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {placeholderCount > 0 && (
                  <div className="space-y-3 rounded-2xl border border-border/70 p-4">
                    <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Parameter preview
                    </div>
                    {Array.from({ length: placeholderCount }, (_, i) => (
                      <div key={i} className="space-y-1">
                        <Label htmlFor={`tpl-param-${i}`}>Parameter {`{{${i + 1}}}`}</Label>
                        <Input
                          id={`tpl-param-${i}`}
                          placeholder={`Value for {{${i + 1}}}`}
                          value={previewParams[i] ?? ""}
                          onChange={(e) => {
                            const next = [...previewParams];
                            next[i] = e.target.value;
                            setPreviewParams(next);
                          }}
                        />
                      </div>
                    ))}
                    <div className="rounded-xl bg-secondary/40 p-3 text-sm">
                      <div className="text-xs font-medium text-muted-foreground">Rendered body</div>
                      <p className="mt-1 whitespace-pre-wrap">
                        {renderBodyPreview(bodyComp?.text, previewParams)}
                      </p>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
