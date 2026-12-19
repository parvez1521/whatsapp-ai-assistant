import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantContext } from "@/lib/database/tenant-authorization";
import { createTenantAuditLog } from "@/lib/services/audit-service";
import type { BotSettingInput, BusinessProfileInput, FAQInput } from "@/lib/validation/business";

export async function getBusinessWorkspace(tx: DatabaseTransaction, context: TenantContext) {
  return tx.business.findFirst({
    where: { id: context.businessId, organizationId: context.organizationId },
    include: {
      botSetting: true,
      faqs: {
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      },
    },
  });
}

export async function updateBusinessProfile({
  tx,
  context,
  input,
}: {
  tx: DatabaseTransaction;
  context: TenantContext;
  input: BusinessProfileInput;
}) {
  const business = await tx.business.update({
    where: { id: context.businessId },
    data: {
      name: input.name,
      category: input.category,
      timezone: input.timezone,
      phoneNumber: input.phoneNumber || null,
      location: input.location || null,
    },
  });

  await createTenantAuditLog(tx, {
    action: "business.updated",
    businessId: context.businessId,
    entityId: business.id,
    entityType: "business",
    payload: input,
    userId: context.userId,
  });

  return business;
}

export async function updateBotSettings({
  tx,
  context,
  input,
}: {
  tx: DatabaseTransaction;
  context: TenantContext;
  input: BotSettingInput;
}) {
  const botSetting = await tx.botSetting.upsert({
    where: {
      businessId: context.businessId,
    },
    update: {
      openingHours: input.openingHours || null,
      servicesOffered: input.servicesOffered || null,
      pricingNotes: input.pricingNotes || null,
      toneOfVoice: input.toneOfVoice || null,
      businessDescription: input.businessDescription || null,
      responseLanguage: input.responseLanguage,
      responseStyle: input.responseStyle,
      customInstructions: input.customInstructions || null,
      greetingMessage: input.greetingMessage || null,
      fallbackMessage: input.fallbackMessage || null,
      maxResponseLength: input.maxResponseLength,
      escalationMessage: input.escalationMessage,
      leadCaptureEnabled: input.leadCaptureEnabled,
      bookingCaptureEnabled: input.bookingCaptureEnabled,
      autoReplyEnabled: input.autoReplyEnabled,
    },
    create: {
      businessId: context.businessId,
      openingHours: input.openingHours || null,
      servicesOffered: input.servicesOffered || null,
      pricingNotes: input.pricingNotes || null,
      toneOfVoice: input.toneOfVoice || null,
      businessDescription: input.businessDescription || null,
      responseLanguage: input.responseLanguage,
      responseStyle: input.responseStyle,
      customInstructions: input.customInstructions || null,
      greetingMessage: input.greetingMessage || null,
      fallbackMessage: input.fallbackMessage || null,
      maxResponseLength: input.maxResponseLength,
      escalationMessage: input.escalationMessage,
      leadCaptureEnabled: input.leadCaptureEnabled,
      bookingCaptureEnabled: input.bookingCaptureEnabled,
      autoReplyEnabled: input.autoReplyEnabled,
    },
  });

  await createTenantAuditLog(tx, {
    action: "bot-settings.updated",
    businessId: context.businessId,
    entityId: botSetting.id,
    entityType: "botSetting",
    payload: input,
    userId: context.userId,
  });

  return botSetting;
}

export async function upsertFaq({
  tx,
  context,
  input,
}: {
  tx: DatabaseTransaction;
  context: TenantContext;
  input: FAQInput;
}) {
  if (input.id) {
    const existingFaq = await tx.fAQ.findFirst({
      where: {
        id: input.id,
        businessId: context.businessId,
      },
      select: { id: true },
    });

    if (!existingFaq) {
      throw new Error("FAQ not found.");
    }

    const faq = await tx.fAQ.update({
      where: {
        id: input.id,
      },
      data: {
        question: input.question,
        answer: input.answer,
        sortOrder: input.sortOrder,
        isActive: input.isActive,
      },
    });

    await createTenantAuditLog(tx, {
      action: "faq.updated",
      businessId: context.businessId,
      entityId: faq.id,
      entityType: "faq",
      payload: input,
      userId: context.userId,
    });

    return faq;
  }

  const faq = await tx.fAQ.create({
    data: {
      businessId: context.businessId,
      question: input.question,
      answer: input.answer,
      sortOrder: input.sortOrder,
      isActive: input.isActive,
    },
  });

  await createTenantAuditLog(tx, {
    action: "faq.created",
    businessId: context.businessId,
    entityId: faq.id,
    entityType: "faq",
    payload: input,
    userId: context.userId,
  });

  return faq;
}

export async function deleteFaq({
  tx,
  context,
  faqId,
}: {
  tx: DatabaseTransaction;
  context: TenantContext;
  faqId: string;
}) {
  const existingFaq = await tx.fAQ.findFirst({
    where: {
      id: faqId,
      businessId: context.businessId,
    },
    select: { id: true },
  });

  if (!existingFaq) {
    throw new Error("FAQ not found.");
  }

  const faq = await tx.fAQ.delete({
    where: {
      id: faqId,
    },
  });

  await createTenantAuditLog(tx, {
    action: "faq.deleted",
    businessId: context.businessId,
    entityId: faq.id,
    entityType: "faq",
    userId: context.userId,
  });
}
