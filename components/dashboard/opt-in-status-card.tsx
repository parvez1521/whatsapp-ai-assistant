"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function OptInStatusCard({
  phone,
  contactId,
  initialOptedIn,
  initialOptedOut,
  initialSource,
  initialEvidenceNote,
}: {
  phone: string;
  contactId: string | null;
  initialOptedIn: boolean;
  initialOptedOut: boolean;
  initialSource: string | null;
  initialEvidenceNote: string | null;
}) {
  const router = useRouter();
  const [optedIn, setOptedIn] = useState(initialOptedIn);
  const [optedOut, setOptedOut] = useState(initialOptedOut);
  const [source, setSource] = useState(initialSource);
  const [busy, setBusy] = useState(false);

  async function updateOptIn(action: "opt_in" | "opt_out") {
    setBusy(true);
    try {
      const response = await fetch("/api/whatsapp/opt-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          phone,
          contactId,
          source: action === "opt_in" ? "staff_recorded" : "opt_out",
          evidenceNote:
            action === "opt_in"
              ? "Recorded by staff on conversation view"
              : "Opt-out recorded by staff on conversation view",
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(payload?.error || "Unable to update opt-in status.");
        return;
      }
      setOptedIn(Boolean(payload.optedIn));
      setOptedOut(Boolean(payload.optedOut));
      setSource(payload.record?.source ?? null);
      toast.success(action === "opt_in" ? "Opt-in recorded." : "Opt-out recorded.");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="text-base">Template opt-in status</CardTitle>
          <CardDescription>
            Approved WhatsApp templates require active customer opt-in and no opt-out.
          </CardDescription>
        </div>
        <Badge variant={optedOut ? "warning" : optedIn ? "success" : "default"}>
          {optedOut ? "Opted out" : optedIn ? "Opted in" : "No opt-in"}
        </Badge>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="text-xs text-muted-foreground">
          {source ? `Source: ${source}` : "No opt-in record on file."}
          {initialEvidenceNote ? ` · ${initialEvidenceNote}` : ""}
        </div>
        <div className="flex flex-wrap gap-2">
          {!optedIn && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => updateOptIn("opt_in")}>
              Record opt-in
            </Button>
          )}
          {!optedOut && (
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => updateOptIn("opt_out")}>
              Record opt-out
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
