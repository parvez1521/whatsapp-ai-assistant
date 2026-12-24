"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

type Turn = { question: string; reply?: string; metadata?: { intent?: string; selectedLanguage?: string; confidence?: string; provider?: string; model?: string | null; fallbackReason?: string | null; needsHumanFollowUp?: boolean; sources?: Array<{ title: string; sourceType: string }> }; error?: string };

export function AIPlayground() {
  const [question, setQuestion] = useState(""); const [turns, setTurns] = useState<Turn[]>([]); const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (!question.trim()) return;
    const ask = question; setQuestion(""); setBusy(true); setTurns((items) => [...items, { question: ask }]);
    const response = await fetch("/api/ai/playground", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: ask, history: turns.flatMap((turn) => turn.reply ? [{ role: "customer", content: turn.question }, { role: "assistant", content: turn.reply }] : []).slice(-24) }) }); const payload = await response.json();
    setTurns((items) => items.map((turn, index) => index === items.length - 1 ? response.ok ? { ...turn, reply: payload.replyText, metadata: payload } : { ...turn, error: payload.error } : turn)); setBusy(false);
  }
  return <div className="grid gap-5 lg:grid-cols-[1fr_320px]"><Card><CardContent className="space-y-4 p-5"><div className="rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm"><strong>Test environment</strong> Â· Responses and messages here are not saved as customer chats and are never sent to WhatsApp.</div><div className="min-h-72 space-y-3">{turns.length === 0 && <p className="py-16 text-center text-sm text-muted-foreground">Try: â€œWhat are your opening hours?â€</p>}{turns.map((turn, i) => <div key={`${i}-${turn.question}`} className="space-y-2"><p className="ml-auto max-w-[85%] rounded-2xl bg-primary px-4 py-3 text-sm text-primary-foreground">{turn.question}</p>{turn.reply && <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-secondary px-4 py-3 text-sm">{turn.reply}</p>}{turn.error && <p role="alert" className="text-sm text-destructive">{turn.error}</p>}</div>)}</div><form onSubmit={submit} className="flex gap-2"><Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask your assistantâ€¦" maxLength={3000} /><Button disabled={busy}>{busy ? "Thinkingâ€¦" : "Send test"}</Button></form></CardContent></Card><div className="space-y-3"><h2 className="font-semibold">Response details</h2>{[...turns].reverse().find((turn) => turn.metadata)?.metadata ? (() => { const info = [...turns].reverse().find((turn) => turn.metadata)!.metadata!; return <Card><CardContent className="space-y-3 p-4 text-sm"><p>Intent: <b>{info.intent}</b></p><p>Language: <b>{info.selectedLanguage}</b></p><p>Confidence: <b>{info.confidence}</b></p><p>Provider: <b>{info.provider || "rules"}</b></p><p>Model: <b>{info.model || "none"}</b></p>{info.fallbackReason && <p className="text-amber-700">Fallback: {info.fallbackReason}</p>}{info.needsHumanFollowUp && <p className="text-amber-700">Human follow-up recommended.</p>}<div><p className="font-medium">Sources</p>{info.sources?.length ? info.sources.map((s) => <p key={s.title} className="text-muted-foreground">{s.title} Â· {s.sourceType}</p>) : <p className="text-muted-foreground">No knowledge source matched.</p>}</div></CardContent></Card>; })() : <Card><CardContent className="p-4 text-sm text-muted-foreground">Intent, language, confidence, and retrieved sources appear here after a test.</CardContent></Card>}</div></div>;
}
