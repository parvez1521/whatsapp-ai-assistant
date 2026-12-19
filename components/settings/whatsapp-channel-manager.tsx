"use client";

import { AlertCircle, CheckCircle2, CircleDashed, ExternalLink, Loader2, MessageCircle, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch } from "@/lib/fetcher";

type ChannelStatus = "PENDING_CREDENTIALS" | "CONNECTED" | "ERROR" | "DISCONNECTED";
type ChannelView = {
  id: string;
  displayName: string | null;
  phoneNumberId: string;
  whatsappBusinessAccountId: string | null;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  connectionStatus: ChannelStatus;
  lastVerifiedAt: string | null;
  lastErrorCode: string | null;
  hasStoredCredential: boolean;
};

function statusPresentation(status: ChannelStatus) {
  if (status === "CONNECTED") return { label: "Connected", className: "border-emerald-200 bg-emerald-50 text-emerald-700", Icon: CheckCircle2 };
  if (status === "ERROR") return { label: "Needs attention", className: "border-rose-200 bg-rose-50 text-rose-700", Icon: AlertCircle };
  if (status === "PENDING_CREDENTIALS") return { label: "Credentials needed", className: "border-amber-200 bg-amber-50 text-amber-800", Icon: CircleDashed };
  return { label: "Disconnected", className: "border-border bg-muted text-muted-foreground", Icon: CircleDashed };
}

function ErrorText({ children }: { children: string }) {
  return <p className="mt-2 text-sm text-destructive" role="alert">{children}</p>;
}

export function WhatsAppChannelManager({ initialChannels, webhookUrl }: { initialChannels: ChannelView[]; webhookUrl: string }) {
  const [channels, setChannels] = useState(initialChannels);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  function replaceChannel(channel: ChannelView) {
    setChannels((current) => {
      const exists = current.some((item) => item.id === channel.id);
      return exists ? current.map((item) => item.id === channel.id ? channel : item) : [...current, channel];
    });
  }

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusyKey("new");
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      const channel = await apiFetch<ChannelView>("/api/settings/whatsapp", {
        method: "POST",
        body: JSON.stringify({
          displayName: form.get("displayName"),
          phoneNumberId: form.get("phoneNumberId"),
          whatsappBusinessAccountId: form.get("whatsappBusinessAccountId"),
          accessToken: form.get("accessToken"),
        }),
      });
      replaceChannel(channel);
      formElement.reset();
      toast.success("WhatsApp number verified and connected.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to connect this number.");
    } finally {
      setBusyKey(null);
    }
  }

  async function verify(channelId: string) {
    setError("");
    setBusyKey(channelId);
    try {
      const channel = await apiFetch<ChannelView>(`/api/settings/whatsapp/${channelId}/verify`, { method: "POST" });
      replaceChannel(channel);
      toast.success("WhatsApp connection verified.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to verify this connection.");
    } finally {
      setBusyKey(null);
    }
  }

  async function updateCredentials(event: FormEvent<HTMLFormElement>, channelId: string) {
    event.preventDefault();
    setError("");
    setBusyKey(channelId);
    const form = new FormData(event.currentTarget);
    try {
      const channel = await apiFetch<ChannelView>(`/api/settings/whatsapp/${channelId}`, {
        method: "PUT",
        body: JSON.stringify({
          displayName: form.get("displayName"),
          phoneNumberId: form.get("phoneNumberId"),
          whatsappBusinessAccountId: form.get("whatsappBusinessAccountId"),
          accessToken: form.get("accessToken"),
        }),
      });
      replaceChannel(channel);
      setEditingId(null);
      toast.success("Credentials verified and updated.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update credentials.");
    } finally {
      setBusyKey(null);
    }
  }

  async function disconnect(channel: ChannelView) {
    if (!window.confirm(`Disconnect ${channel.displayName || channel.displayPhoneNumber || channel.phoneNumberId}? The saved token will be removed.`)) return;
    setError("");
    setBusyKey(channel.id);
    try {
      const updated = await apiFetch<ChannelView>(`/api/settings/whatsapp/${channel.id}`, { method: "DELETE" });
      replaceChannel(updated);
      toast.success("WhatsApp number disconnected.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to disconnect this number.");
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700"><MessageCircle size={19} /></div>
            <div>
              <CardTitle>Connected WhatsApp numbers</CardTitle>
              <CardDescription className="mt-1">Each number keeps its own encrypted credentials and conversation history.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {channels.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border px-5 py-8 text-center">
              <p className="font-medium">No WhatsApp numbers connected</p>
              <p className="mt-1 text-sm text-muted-foreground">Add a number below. It becomes connected only after Meta verifies it.</p>
            </div>
          ) : channels.map((channel) => {
            const presentation = statusPresentation(channel.connectionStatus);
            const Icon = presentation.Icon;
            return (
              <div key={channel.id} className="rounded-xl border border-border bg-background p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><MessageCircle size={18} /></span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold">{channel.displayName || channel.verifiedName || channel.displayPhoneNumber || "WhatsApp number"}</h3>
                        <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${presentation.className}`}><Icon size={12} />{presentation.label}</span>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{channel.displayPhoneNumber || "Display number not provided by Meta"}</p>
                      <p className="mt-1 break-all text-xs text-muted-foreground">Phone Number ID: {channel.phoneNumberId}</p>
                      <p className="break-all text-xs text-muted-foreground">WABA ID: {channel.whatsappBusinessAccountId || "Needs configuration"}</p>
                    </div>
                  </div>
                  {channel.connectionStatus === "CONNECTED" ? <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700"><ShieldCheck size={14} /> Meta verified</span> : null}
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="text-xs text-muted-foreground">
                    <span>{channel.hasStoredCredential ? "Access token stored securely" : "No access token stored"}</span>
                    {channel.lastVerifiedAt ? <span> · Verified {new Date(channel.lastVerifiedAt).toLocaleString("en-US", { timeZone: "UTC" })} UTC</span> : null}
                    {channel.lastErrorCode ? <span className="text-rose-700"> · Error: {channel.lastErrorCode}</span> : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button disabled={busyKey === channel.id || !channel.hasStoredCredential} onClick={() => void verify(channel.id)} size="sm" type="button" variant="outline">
                      {busyKey === channel.id ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw size={14} />} Verify connection
                    </Button>
                    <Button disabled={busyKey === channel.id} onClick={() => setEditingId(editingId === channel.id ? null : channel.id)} size="sm" type="button" variant="outline">Update credentials</Button>
                    <Button disabled={busyKey === channel.id || !channel.hasStoredCredential} onClick={() => void disconnect(channel)} size="sm" type="button" variant="outline">
                      <Trash2 size={14} /> Disconnect
                    </Button>
                  </div>
                </div>
                {editingId === channel.id ? (
                  <form className="mt-4 space-y-4 border-t border-border pt-4" onSubmit={(event) => void updateCredentials(event, channel.id)}>
                    <p className="text-sm font-semibold">Replace this number&apos;s credentials</p>
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="space-y-1.5 text-sm font-medium">Display name<input className="mt-1 flex h-11 w-full rounded-xl border border-border bg-background px-3 text-sm" defaultValue={channel.displayName || ""} maxLength={120} name="displayName" /></label>
                      <label className="space-y-1.5 text-sm font-medium">Phone Number ID<Input autoComplete="off" defaultValue={channel.phoneNumberId} inputMode="numeric" name="phoneNumberId" required /></label>
                      <label className="space-y-1.5 text-sm font-medium">WhatsApp Business Account ID<Input autoComplete="off" defaultValue={channel.whatsappBusinessAccountId || ""} inputMode="numeric" name="whatsappBusinessAccountId" required /></label>
                      <label className="space-y-1.5 text-sm font-medium">New system-user access token<Input autoComplete="new-password" name="accessToken" required type="password" /></label>
                    </div>
                    <p className="text-xs text-muted-foreground">The new token replaces the saved one only after Meta verifies it. It will not be shown again.</p>
                    <div className="flex gap-2"><Button disabled={busyKey === channel.id} type="submit">{busyKey === channel.id ? <Loader2 className="size-4 animate-spin" /> : null}Update credentials</Button><Button onClick={() => setEditingId(null)} type="button" variant="outline">Cancel</Button></div>
                  </form>
                ) : null}
              </div>
            );
          })}
          {error ? <ErrorText>{error}</ErrorText> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-start gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary"><Plus size={19} /></div>
            <div><CardTitle>Connect WhatsApp</CardTitle><CardDescription className="mt-1">Your details are sent to Meta for verification, then the access token is encrypted before it is stored.</CardDescription></div>
          </div>
        </CardHeader>
        <CardContent>
          <form className="space-y-4" onSubmit={(event) => void connect(event)}>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-1.5 text-sm font-medium">Display name <span className="font-normal text-muted-foreground">(optional)</span><Input autoComplete="organization" maxLength={120} name="displayName" placeholder="Main business number" /></label>
              <label className="space-y-1.5 text-sm font-medium">Phone Number ID<Input autoComplete="off" inputMode="numeric" name="phoneNumberId" placeholder="From Meta WhatsApp API Setup" required /></label>
              <label className="space-y-1.5 text-sm font-medium">WhatsApp Business Account ID<Input autoComplete="off" inputMode="numeric" name="whatsappBusinessAccountId" placeholder="Your WABA ID" required /></label>
              <label className="space-y-1.5 text-sm font-medium">System-user access token<Input autoComplete="new-password" name="accessToken" placeholder="Paste token; it is never shown again" required type="password" /></label>
            </div>
            <p className="text-xs leading-5 text-muted-foreground">Use a long-lived system-user token with the WhatsApp permissions required by your Meta app. We verify the phone number belongs to the selected WABA before saving the encrypted credential.</p>
            <Button disabled={busyKey === "new"} type="submit">{busyKey === "new" ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck size={16} />}Connect WhatsApp</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Before you connect</CardTitle><CardDescription>Manual setup needs a Meta developer app and an HTTPS webhook for live traffic.</CardDescription></CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <ol className="list-decimal space-y-2 pl-5">
            <li>Create a Meta app and add the WhatsApp product.</li>
            <li>From WhatsApp API Setup, copy the Phone Number ID and WABA ID, then create a system-user token with the approved WhatsApp permissions.</li>
            <li>Configure the webhook URL as <code className="rounded bg-muted px-1.5 py-0.5">{webhookUrl}</code> and subscribe to messages.</li>
            <li>Set <code className="rounded bg-muted px-1.5 py-0.5">META_APP_SECRET</code> and <code className="rounded bg-muted px-1.5 py-0.5">WHATSAPP_WEBHOOK_VERIFY_TOKEN</code> on the server. Signed webhooks fail closed.</li>
          </ol>
          <a className="inline-flex items-center gap-1 text-primary hover:underline" href="https://developers.facebook.com/documentation/business-messaging/whatsapp/overview" rel="noreferrer" target="_blank">Official Meta WhatsApp documentation <ExternalLink size={13} /></a>
          <p className="text-xs">This manual connection does not run Embedded Signup. Only message opted-in customers and follow Meta&apos;s messaging policies. An HTTPS callback is required before Meta can deliver webhooks.</p>
        </CardContent>
      </Card>
    </div>
  );
}
