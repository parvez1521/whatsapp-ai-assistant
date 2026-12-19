"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Bot, GitBranch, Plus, Workflow } from "lucide-react";
import { Button } from "@/components/ui/button";
import { workflowTemplates } from "@/lib/automation/workflow-templates";

type WorkflowRow = {
  id: string; name: string; description: string | null; status: "DRAFT" | "ACTIVE" | "DISABLED";
  activeVersion: number | null; updatedAt: string; _count: { versions: number; executions: number };
};

const iconByTemplate = { restaurant: "R", salon: "S", "real-estate": "H", coaching: "C", ecommerce: "E", general: "G" };

export function WorkflowList({ initialWorkflows }: { initialWorkflows: WorkflowRow[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function createFromTemplate(template: (typeof workflowTemplates)[number]) {
    setBusy(template.id); setError(null);
    try {
      const response = await fetch("/api/automations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: template.name, description: template.description, template: template.id }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Could not create workflow.");
      router.push(`/automations/${data.id}`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create workflow."); }
    finally { setBusy(null); }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-primary"><Workflow className="size-4" /> Automations</div>
          <h1 className="text-3xl font-semibold tracking-tight">Build a better first reply.</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Route incoming WhatsApp messages, answer with your approved business knowledge, or bring your team into the conversation.</p>
        </div>
        <Button onClick={() => document.getElementById("starter-flows")?.scrollIntoView({ behavior: "smooth" })}><Plus className="size-4" /> New workflow</Button>
      </div>

      {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>}
      <section aria-labelledby="your-workflows-heading" className="overflow-hidden rounded-2xl border border-border bg-white">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div><h2 id="your-workflows-heading" className="font-semibold">Your workflows</h2><p className="mt-1 text-sm text-muted-foreground">Drafts stay private until you publish and activate a version.</p></div>
          <Link href="/automations/history" className="text-sm font-medium text-primary hover:underline">Execution history</Link>
        </div>
        {initialWorkflows.length ? <div className="divide-y divide-border">
          {initialWorkflows.map((workflow) => (
            <Link key={workflow.id} href={`/automations/${workflow.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#e7f3ec] text-primary"><GitBranch className="size-4" /></div>
                <div className="min-w-0"><div className="truncate font-medium">{workflow.name}</div><div className="mt-1 truncate text-xs text-muted-foreground">{workflow.description ?? "No description"}</div></div>
              </div>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span>{workflow._count.versions} versions</span><span>{workflow._count.executions} runs</span>
                <span className={`rounded-full px-2.5 py-1 font-medium ${workflow.status === "ACTIVE" ? "bg-[#e7f3ec] text-[#186b3a]" : workflow.status === "DISABLED" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-800"}`}>{workflow.status === "ACTIVE" ? `Active · v${workflow.activeVersion}` : workflow.status === "DISABLED" ? "Off" : "Draft"}</span>
                <ArrowRight className="size-4" />
              </div>
            </Link>
          ))}
        </div> : <div className="px-6 py-12 text-center"><div className="mx-auto grid size-12 place-items-center rounded-2xl bg-secondary text-primary"><Bot className="size-5" /></div><h3 className="mt-4 font-semibold">Start with a proven flow</h3><p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Choose a starter below, then shape the reply and handover path for your business.</p></div>}
      </section>

      <section id="starter-flows" aria-labelledby="starter-heading" className="space-y-4">
        <div><h2 id="starter-heading" className="text-xl font-semibold">Starter workflows</h2><p className="mt-1 text-sm text-muted-foreground">Each flow is an editable draft. WhatsApp sending stays off until you activate a published version.</p></div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {workflowTemplates.map((template) => (
            <article key={template.id} className="group flex min-h-44 flex-col rounded-2xl border border-border bg-white p-5 transition hover:border-primary/40 hover:shadow-sm">
              <div className="flex items-center justify-between"><span className="grid size-9 place-items-center rounded-lg bg-[#e7f3ec] text-sm font-semibold text-primary">{iconByTemplate[template.id]}</span><span className="text-xs text-muted-foreground">{template.category}</span></div>
              <h3 className="mt-4 font-semibold">{template.name}</h3><p className="mt-1 flex-1 text-sm leading-5 text-muted-foreground">{template.description}</p>
              <Button className="mt-4 w-full" variant="outline" disabled={busy !== null} onClick={() => void createFromTemplate(template)}>{busy === template.id ? "Creating…" : "Use this workflow"}<ArrowRight className="size-4" /></Button>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
