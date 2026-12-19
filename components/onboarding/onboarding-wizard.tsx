"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, SkipForward, ArrowRight } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { OnboardingStepKey, OnboardingStepsMap } from "@/lib/onboarding/onboarding-service";

type OnboardingStateDto = {
  currentStep: OnboardingStepKey | "completed";
  steps: OnboardingStepsMap;
  completedAt: string | null;
  business: { name: string; timezone: string; category: string };
  facts: {
    hasConnectedChannel: boolean;
    knowledgeDocumentCount: number;
    enabledScheduleDays: number;
    syncedTemplateCount: number;
  };
};

const STEP_META: Array<{
  key: OnboardingStepKey;
  title: string;
  description: string;
  href: string;
  actionLabel: string;
}> = [
  {
    key: "business_profile",
    title: "1. Business profile & timezone",
    description: "Confirm your business name, category, and IANA timezone used by schedules and workflows.",
    href: "/settings/business",
    actionLabel: "Edit business profile",
  },
  {
    key: "whatsapp_channel",
    title: "2. Connect WhatsApp Cloud API",
    description: "Enter your official Meta Phone Number ID, WABA ID, and access token, then verify the channel.",
    href: "/settings/whatsapp",
    actionLabel: "Configure WhatsApp",
  },
  {
    key: "knowledge_base",
    title: "3. Add knowledge base entries",
    description: "Upload documents or add FAQs so the AI receptionist answers with your verified business facts.",
    href: "/settings/knowledge",
    actionLabel: "Open knowledge base",
  },
  {
    key: "booking_schedule",
    title: "4. Configure booking availability",
    description: "Set weekly hours, slot duration, buffers, and date exceptions for appointment booking.",
    href: "/settings/booking",
    actionLabel: "Set booking schedule",
  },
  {
    key: "whatsapp_templates",
    title: "5. Sync WhatsApp templates",
    description: "Sync template approval statuses from your Meta WABA. Only APPROVED templates can be sent.",
    href: "/settings/templates",
    actionLabel: "Sync templates",
  },
  {
    key: "simulator",
    title: "6. Test conversation simulator",
    description: "Run a test conversation in the playground to verify AI replies, knowledge retrieval, and booking capture.",
    href: "/settings/playground",
    actionLabel: "Open simulator",
  },
];

export function OnboardingWizard({ initialState }: { initialState: OnboardingStateDto }) {
  const router = useRouter();
  const [state, setState] = useState<OnboardingStateDto>(initialState);
  const [busyStep, setBusyStep] = useState<string | null>(null);

  const completedOrSkipped = STEP_META.filter(
    (s) => state.steps[s.key].status !== "pending",
  ).length;

  async function updateStep(step: OnboardingStepKey, action: "complete" | "skip" | "reopen") {
    setBusyStep(step);
    try {
      const response = await fetch("/api/onboarding", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ step, action }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        toast.error(payload?.error || "Unable to update onboarding step.");
        return;
      }
      setState(payload);
      toast.success(
        action === "complete"
          ? "Step marked completed."
          : action === "skip"
            ? "Step skipped for now."
            : "Step reopened.",
      );
      router.refresh();
    } finally {
      setBusyStep(null);
    }
  }

  function factBadge(key: OnboardingStepKey): string | null {
    if (key === "business_profile") return `${state.business.name} · ${state.business.timezone}`;
    if (key === "whatsapp_channel") return state.facts.hasConnectedChannel ? "Channel connected" : "Not connected";
    if (key === "knowledge_base") return `${state.facts.knowledgeDocumentCount} document(s)`;
    if (key === "booking_schedule") return `${state.facts.enabledScheduleDays} open day(s)`;
    if (key === "whatsapp_templates") return `${state.facts.syncedTemplateCount} template(s) synced`;
    return null;
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Workspace setup progress</CardTitle>
            <CardDescription>
              {completedOrSkipped} of {STEP_META.length} steps completed or skipped. Progress is saved per workspace.
            </CardDescription>
          </div>
          <Badge variant={state.currentStep === "completed" ? "success" : "info"}>
            {state.currentStep === "completed" ? "Setup complete" : "In progress"}
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-secondary">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${Math.round((completedOrSkipped / STEP_META.length) * 100)}%` }}
            />
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {STEP_META.map((step) => {
          const entry = state.steps[step.key];
          const isCurrent = state.currentStep === step.key;
          const fact = factBadge(step.key);
          return (
            <Card key={step.key} className={isCurrent ? "border-primary/60" : undefined}>
              <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {entry.status === "completed" ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                    ) : entry.status === "skipped" ? (
                      <SkipForward className="h-5 w-5 shrink-0 text-amber-600" />
                    ) : (
                      <Circle className="h-5 w-5 shrink-0 text-muted-foreground" />
                    )}
                    <h3 className="font-semibold">{step.title}</h3>
                    <Badge
                      variant={
                        entry.status === "completed"
                          ? "success"
                          : entry.status === "skipped"
                            ? "warning"
                            : "default"
                      }
                    >
                      {entry.status === "completed"
                        ? "Completed"
                        : entry.status === "skipped"
                          ? "Skipped"
                          : "Pending"}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{step.description}</p>
                  {fact && <p className="text-xs font-medium text-muted-foreground">Current state: {fact}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Button asChild variant="outline" size="sm">
                    <Link href={step.href}>
                      {step.actionLabel}
                      <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                    </Link>
                  </Button>
                  {entry.status === "pending" ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        disabled={busyStep === step.key}
                        onClick={() => updateStep(step.key, "complete")}
                      >
                        Mark complete
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={busyStep === step.key}
                        onClick={() => updateStep(step.key, "skip")}
                      >
                        Skip
                      </Button>
                    </>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={busyStep === step.key}
                      onClick={() => updateStep(step.key, "reopen")}
                    >
                      Reopen
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
