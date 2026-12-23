"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { FreeProviderInfo } from "@/lib/ai/providers/free-model-catalog";

type SettingView = {
  provider: string;
  model: string;
  enabled: boolean;
  priority: number;
  keyConfigured: boolean;
  keySource: "organization" | "environment" | "server" | "none";
};

type ViewPayload = {
  catalog: FreeProviderInfo[];
  excludedProvidersNote: string;
  settings: SettingView[];
  cloudflare: { configured: boolean; model: string };
  environmentProviders: string[];
};

type Draft = {
  model: string;
  enabled: boolean;
  priority: number;
  apiKey: string;
  keyConfigured: boolean;
  keySource: SettingView["keySource"];
  hasRow: boolean;
};

function draftFor(info: FreeProviderInfo, settings: SettingView[], payload: ViewPayload): Draft {
  const rows = settings.filter((setting) => setting.provider === info.id);
  const row = rows[0];
  const model = row?.model ?? (info.id === "cloudflare" ? payload.cloudflare.model : info.models[0].id);
  const modelRow = rows.find((setting) => setting.model === model) ?? row;
  return {
    model,
    enabled: modelRow?.enabled ?? !info.defaultDisabled,
    priority: modelRow?.priority ?? info.priority,
    apiKey: "",
    keyConfigured: Boolean(modelRow?.keyConfigured),
    keySource:
      modelRow?.keySource ??
      (info.id === "cloudflare"
        ? payload.cloudflare.configured
          ? "server"
          : "none"
        : payload.environmentProviders.includes(info.id)
          ? "environment"
          : "none"),
    hasRow: Boolean(modelRow),
  };
}

export function AIModelsManager({ initialPayload }: { initialPayload: ViewPayload }) {
  const [payload, setPayload] = useState<ViewPayload>(initialPayload);
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(initialPayload.catalog.map((info) => [info.id, draftFor(info, initialPayload.settings, initialPayload)])),
  );
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const response = await fetch("/api/settings/ai-models");
    const data = (await response.json().catch(() => null)) as ViewPayload | { error?: string } | null;
    if (!response.ok || !data || !("catalog" in data)) {
      setError((data as { error?: string } | null)?.error ?? "Could not load AI model settings.");
      return;
    }
    setPayload(data);
    setDrafts(Object.fromEntries(data.catalog.map((info) => [info.id, draftFor(info, data.settings, data)])));
  }

  function update(providerId: string, patch: Partial<Draft>) {
    setDrafts((current) => ({ ...current, [providerId]: { ...current[providerId], ...patch } }));
  }

  function changeModel(info: FreeProviderInfo, model: string) {
    const row = payload.settings.find((setting) => setting.provider === info.id && setting.model === model);
    update(info.id, {
      model,
      apiKey: "",
      enabled: row?.enabled ?? drafts[info.id]?.enabled ?? !info.defaultDisabled,
      priority: row?.priority ?? drafts[info.id]?.priority ?? info.priority,
      keyConfigured: Boolean(row?.keyConfigured),
      hasRow: Boolean(row),
      keySource:
        row?.keySource ??
        (info.id === "cloudflare"
          ? payload.cloudflare.configured
            ? "server"
            : "none"
          : payload.environmentProviders.includes(info.id)
            ? "environment"
            : "none"),
    });
  }

  async function save(info: FreeProviderInfo) {
    const draft = drafts[info.id];
    if (!draft) return;
    setBusy(info.id);
    setMessage(null);
    setError(null);
    const response = await fetch("/api/settings/ai-models", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider: info.id,
        model: draft.model,
        enabled: draft.enabled,
        priority: draft.priority,
        ...(draft.apiKey.trim() ? { apiKey: draft.apiKey.trim() } : {}),
      }),
    });
    const data = await response.json().catch(() => null);
    setBusy(null);
    if (!response.ok) {
      setError(data?.error ?? `Could not save ${info.label}.`);
      return;
    }
    setMessage(`${info.label} saved. The key is stored encrypted and is never shown again.`);
    await load();
  }

  async function remove(info: FreeProviderInfo) {
    const draft = drafts[info.id];
    if (!draft) return;
    setBusy(info.id);
    setMessage(null);
    setError(null);
    const response = await fetch("/api/settings/ai-models", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: info.id, model: draft.model }),
    });
    const data = await response.json().catch(() => null);
    setBusy(null);
    if (!response.ok) {
      setError(data?.error ?? `Could not remove ${info.label}.`);
      return;
    }
    setMessage(`${info.label} setting removed.`);
    await load();
  }

  const chain = payload.catalog
    .map((info) => ({ info, draft: drafts[info.id] }))
    .filter(({ draft }) => draft?.enabled && draft.keySource !== "none")
    .sort((a, b) => (a.draft?.priority ?? 0) - (b.draft?.priority ?? 0));

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-2 p-5 text-sm">
          <p className="font-medium">Current fallback chain</p>
          <p className="text-muted-foreground">
            {chain.length
              ? chain.map(({ info, draft }) => `${info.label} (${draft?.model})`).join(" → ") + " → built-in rules"
              : "No provider key configured yet — replies use built-in rules. Add a free Gemini or Groq key below; Cloudflare joins automatically when the server token is set."}
          </p>
          <p className="text-muted-foreground">{payload.excludedProvidersNote}</p>
          {message && <p className="text-emerald-700">{message}</p>}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
        </CardContent>
      </Card>

      {payload.catalog.map((info) => {
        const draft = drafts[info.id];
        if (!draft) return null;
        const modelInfo = info.models.find((model) => model.id === draft.model);
        return (
          <Card key={info.id}>
            <CardContent className="space-y-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="font-semibold">
                    {info.label}
                    {info.defaultDisabled && <span className="ml-2 text-xs font-medium text-amber-700">trial/eval only</span>}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Free limit: {info.freeLimitSummary} ·{" "}
                    <a className="underline" href={info.signupUrl} target="_blank" rel="noreferrer">
                      Get a free API key
                    </a>
                  </p>
                </div>
                <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium">
                  {draft.keySource === "organization"
                    ? "Key configured (encrypted)"
                    : draft.keySource === "environment"
                      ? "Key configured on server"
                      : draft.keySource === "server"
                        ? "Server Cloudflare key active"
                        : "No key configured"}
                </span>
              </div>

              {info.warnings.map((warning) => (
                <p key={warning} className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  {warning}
                </p>
              ))}

              <div className="grid gap-3 md:grid-cols-[1fr_auto_auto] md:items-end">
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Model</span>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={draft.model}
                    onChange={(event) => changeModel(info, event.target.value)}
                  >
                    {info.models.map((model) => (
                      <option key={model.id} value={model.id}>
                        {model.label} — {model.freeLimit}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-sm">
                  <span className="font-medium">Priority (lower first)</span>
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="outline" onClick={() => update(info.id, { priority: Math.max(1, draft.priority - 5) })} aria-label={`Move ${info.label} up`}>
                      ↑
                    </Button>
                    <Input
                      type="number"
                      min={1}
                      max={999}
                      className="w-20"
                      value={draft.priority}
                      onChange={(event) => update(info.id, { priority: Number(event.target.value) || info.priority })}
                    />
                    <Button type="button" variant="outline" onClick={() => update(info.id, { priority: Math.min(999, draft.priority + 5) })} aria-label={`Move ${info.label} down`}>
                      ↓
                    </Button>
                  </div>
                </label>
                <label className="flex items-center gap-2 pb-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={draft.enabled}
                    onChange={(event) => update(info.id, { enabled: event.target.checked })}
                  />
                  Enabled
                </label>
              </div>
              {modelInfo?.note && <p className="text-sm text-muted-foreground">{modelInfo.note}</p>}

              {!info.serverManagedKey && (
                <label className="block space-y-1 text-sm">
                  <span className="font-medium">
                    API key {draft.keyConfigured ? "(leave blank to keep the stored key)" : ""}
                  </span>
                  <Input
                    type="password"
                    autoComplete="off"
                    placeholder={draft.keyConfigured ? "•••••••• stored securely" : `Paste your free ${info.label} API key`}
                    value={draft.apiKey}
                    onChange={(event) => update(info.id, { apiKey: event.target.value })}
                  />
                </label>
              )}

              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={busy === info.id} onClick={() => void save(info)}>
                  {busy === info.id ? "Saving…" : `Save ${info.label}`}
                </Button>
                {draft.hasRow && (
                  <Button type="button" variant="outline" disabled={busy === info.id} onClick={() => void remove(info)}>
                    Remove setting
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
