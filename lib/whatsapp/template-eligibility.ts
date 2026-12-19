import type { DatabaseTransaction } from "@/lib/database/client";

const WINDOW_MS = 24 * 60 * 60 * 1000;

export type EligibilityScopeContext = {
  organizationId: string;
  businessId: string;
};

export function isWithinCustomerServiceWindow(lastInboundAt: Date | null, now = new Date()): boolean {
  if (!lastInboundAt) return false;
  const elapsed = now.getTime() - lastInboundAt.getTime();
  return elapsed >= 0 && elapsed <= WINDOW_MS;
}

export async function recordWhatsAppOptIn(
  tx: DatabaseTransaction,
  context: EligibilityScopeContext,
  input: {
    phone: string;
    contactId?: string | null;
    source: string;
    evidenceNote?: string | null;
    now?: Date;
  },
) {
  const now = input.now ?? new Date();
  return tx.whatsAppOptIn.upsert({
    where: {
      businessId_phone: {
        businessId: context.businessId,
        phone: input.phone,
      },
    },
    create: {
      organizationId: context.organizationId,
      businessId: context.businessId,
      contactId: input.contactId ?? null,
      phone: input.phone,
      source: input.source,
      optedInAt: now,
      optedOutAt: null,
      evidenceNote: input.evidenceNote ?? null,
    },
    update: {
      ...(input.contactId !== undefined ? { contactId: input.contactId } : {}),
      source: input.source,
      optedInAt: now,
      optedOutAt: null,
      ...(input.evidenceNote !== undefined ? { evidenceNote: input.evidenceNote } : {}),
    },
  });
}

export async function recordWhatsAppOptOut(
  tx: DatabaseTransaction,
  context: EligibilityScopeContext,
  input: {
    phone: string;
    evidenceNote?: string | null;
    now?: Date;
  },
) {
  const now = input.now ?? new Date();
  return tx.whatsAppOptIn.upsert({
    where: {
      businessId_phone: {
        businessId: context.businessId,
        phone: input.phone,
      },
    },
    create: {
      organizationId: context.organizationId,
      businessId: context.businessId,
      phone: input.phone,
      source: "opt_out",
      optedInAt: now,
      optedOutAt: now,
      evidenceNote: input.evidenceNote ?? null,
    },
    update: {
      optedOutAt: now,
      ...(input.evidenceNote !== undefined ? { evidenceNote: input.evidenceNote } : {}),
    },
  });
}

export async function getWhatsAppOptInStatus(
  tx: DatabaseTransaction,
  context: Pick<EligibilityScopeContext, "businessId">,
  phone: string,
) {
  const record = await tx.whatsAppOptIn.findUnique({
    where: {
      businessId_phone: {
        businessId: context.businessId,
        phone,
      },
    },
  });
  return {
    optedIn: Boolean(record && !record.optedOutAt),
    optedOut: Boolean(record?.optedOutAt),
    record,
  };
}

export type TemplateEligibilityResult =
  | {
      eligible: true;
      template: {
        id: string;
        name: string;
        language: string;
        status: string;
        components: unknown;
        channelId: string;
      };
    }
  | {
      eligible: false;
      reason: "template_not_found" | "template_not_approved" | "no_opt_in" | "opted_out";
      message: string;
    };

export async function checkTemplateSendEligibility(
  tx: DatabaseTransaction,
  context: Pick<EligibilityScopeContext, "businessId">,
  input: {
    templateId?: string;
    templateName?: string;
    templateLanguage?: string;
    channelId?: string;
    customerPhone: string;
  },
): Promise<TemplateEligibilityResult> {
  const template = input.templateId
    ? await tx.whatsAppTemplate.findFirst({
        where: { id: input.templateId, businessId: context.businessId },
        select: { id: true, name: true, language: true, status: true, components: true, channelId: true },
      })
    : input.templateName && input.templateLanguage
      ? await tx.whatsAppTemplate.findFirst({
          where: {
            businessId: context.businessId,
            ...(input.channelId ? { channelId: input.channelId } : {}),
            name: input.templateName,
            language: input.templateLanguage,
          },
          select: { id: true, name: true, language: true, status: true, components: true, channelId: true },
        })
      : null;

  if (!template) {
    return { eligible: false, reason: "template_not_found", message: "WhatsApp template not found." };
  }

  if (template.status !== "APPROVED") {
    return {
      eligible: false,
      reason: "template_not_approved",
      message: `Template "${template.name}" (${template.language}) is ${template.status}, not APPROVED.`,
    };
  }

  const optIn = await getWhatsAppOptInStatus(tx, context, input.customerPhone);
  if (optIn.optedOut) {
    return {
      eligible: false,
      reason: "opted_out",
      message: `Customer ${input.customerPhone} has opted out of WhatsApp template messages.`,
    };
  }
  if (!optIn.optedIn) {
    return {
      eligible: false,
      reason: "no_opt_in",
      message: `Customer ${input.customerPhone} has no recorded WhatsApp opt-in.`,
    };
  }

  return { eligible: true, template };
}

export async function checkFreeFormSendEligibility(
  tx: DatabaseTransaction,
  context: Pick<EligibilityScopeContext, "businessId">,
  input: { conversationId: string; now?: Date },
): Promise<
  | { eligible: true; lastInboundAt: Date }
  | { eligible: false; reason: "conversation_not_found" | "outside_24h_window"; message: string }
> {
  const now = input.now ?? new Date();
  const [conversation, latestInbound] = await Promise.all([
    tx.conversation.findFirst({
      where: { id: input.conversationId, businessId: context.businessId },
      select: { id: true, lastMessageAt: true },
    }),
    tx.message.findFirst({
      where: { conversationId: input.conversationId, businessId: context.businessId, direction: "INBOUND" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    }),
  ]);

  if (!conversation) {
    return { eligible: false, reason: "conversation_not_found", message: "Conversation not found." };
  }

  const lastInboundAt = latestInbound?.createdAt ?? conversation.lastMessageAt;
  if (!isWithinCustomerServiceWindow(lastInboundAt, now)) {
    return {
      eligible: false,
      reason: "outside_24h_window",
      message: "Free-form text is only permitted inside the 24-hour customer service window; an approved template is required.",
    };
  }

  return { eligible: true, lastInboundAt };
}
