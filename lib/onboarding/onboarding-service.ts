import type { Prisma } from "@/generated/prisma/client";
import type { DatabaseTransaction } from "@/lib/database/client";

export const ONBOARDING_STEP_KEYS = [
  "business_profile",
  "whatsapp_channel",
  "knowledge_base",
  "booking_schedule",
  "whatsapp_templates",
  "simulator",
] as const;

export type OnboardingStepKey = (typeof ONBOARDING_STEP_KEYS)[number];
export type OnboardingStepStatus = "pending" | "completed" | "skipped";

export type OnboardingStepEntry = {
  status: OnboardingStepStatus;
  updatedAt: string | null;
  note?: string | null;
};

export type OnboardingStepsMap = Record<OnboardingStepKey, OnboardingStepEntry>;

export type OnboardingScopeContext = {
  organizationId: string;
  businessId: string;
};

function defaultStepsMap(): OnboardingStepsMap {
  return {
    business_profile: { status: "pending", updatedAt: null },
    whatsapp_channel: { status: "pending", updatedAt: null },
    knowledge_base: { status: "pending", updatedAt: null },
    booking_schedule: { status: "pending", updatedAt: null },
    whatsapp_templates: { status: "pending", updatedAt: null },
    simulator: { status: "pending", updatedAt: null },
  };
}

function normalizeSteps(raw: unknown): OnboardingStepsMap {
  const base = defaultStepsMap();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return base;
  const obj = raw as Record<string, unknown>;
  for (const key of ONBOARDING_STEP_KEYS) {
    const entry = obj[key];
    if (entry && typeof entry === "object" && !Array.isArray(entry)) {
      const e = entry as Record<string, unknown>;
      const status =
        e.status === "completed" || e.status === "skipped" || e.status === "pending"
          ? e.status
          : "pending";
      base[key] = {
        status,
        updatedAt: typeof e.updatedAt === "string" ? e.updatedAt : null,
        note: typeof e.note === "string" ? e.note : null,
      };
    }
  }
  return base;
}

function resolveNextStep(steps: OnboardingStepsMap): OnboardingStepKey | "completed" {
  for (const key of ONBOARDING_STEP_KEYS) {
    if (steps[key].status === "pending") return key;
  }
  return "completed";
}

export async function getOnboardingState(
  tx: DatabaseTransaction,
  context: OnboardingScopeContext,
) {
  const [progress, business, channelCount, kbCount, scheduleCount, templateCount] =
    await Promise.all([
      tx.onboardingProgress.findUnique({ where: { businessId: context.businessId } }),
      tx.business.findUniqueOrThrow({
        where: { id: context.businessId },
        select: { name: true, timezone: true, category: true },
      }),
      tx.whatsAppChannel.count({
        where: { businessId: context.businessId, connectionStatus: "CONNECTED" },
      }),
      tx.knowledgeDocument.count({ where: { businessId: context.businessId } }),
      tx.businessScheduleRule.count({
        where: { businessId: context.businessId, enabled: true },
      }),
      tx.whatsAppTemplate.count({ where: { businessId: context.businessId } }),
    ]);

  const steps = normalizeSteps(progress?.steps);
  const currentStep = progress ? resolveNextStep(steps) : "business_profile";

  return {
    currentStep,
    steps,
    completedAt: progress?.completedAt ?? null,
    business,
    facts: {
      hasConnectedChannel: channelCount > 0,
      knowledgeDocumentCount: kbCount,
      enabledScheduleDays: scheduleCount,
      syncedTemplateCount: templateCount,
    },
  };
}

export async function updateOnboardingStep(
  tx: DatabaseTransaction,
  context: OnboardingScopeContext,
  input: {
    step: OnboardingStepKey;
    action: "complete" | "skip" | "reopen";
    note?: string | null;
    now?: Date;
  },
) {
  const now = input.now ?? new Date();
  const existing = await tx.onboardingProgress.findUnique({
    where: { businessId: context.businessId },
  });
  const steps = normalizeSteps(existing?.steps);
  const nextStatus: OnboardingStepStatus =
    input.action === "complete"
      ? "completed"
      : input.action === "skip"
        ? "skipped"
        : "pending";

  steps[input.step] = {
    status: nextStatus,
    updatedAt: now.toISOString(),
    note: input.note ?? null,
  };

  const currentStep = resolveNextStep(steps);
  const completedAt = currentStep === "completed" ? (existing?.completedAt ?? now) : null;

  await tx.onboardingProgress.upsert({
    where: { businessId: context.businessId },
    create: {
      organizationId: context.organizationId,
      businessId: context.businessId,
      currentStep,
      steps: steps as unknown as Prisma.InputJsonValue,
      completedAt,
    },
    update: {
      currentStep,
      steps: steps as unknown as Prisma.InputJsonValue,
      completedAt,
    },
  });

  return getOnboardingState(tx, context);
}
