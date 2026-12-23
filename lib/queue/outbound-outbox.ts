import type { Prisma } from "@/generated/prisma/client";
import type { SuppliedTemplateParams } from "@/lib/whatsapp/template-validator";

export type OutboundTemplatePayload = {
  kind: "template";
  templateId?: string;
  templateName: string;
  language: string;
  params?: SuppliedTemplateParams;
};

export async function enqueueOutboundMessage(
  tx: Prisma.TransactionClient,
  input: {
    organizationId: string;
    businessId: string;
    channelId: string;
    conversationId: string;
    messageId: string;
    idempotencyKey: string;
    payload?: OutboundTemplatePayload | Prisma.InputJsonValue;
    /** Future time before which the worker must not send (scheduled reminders). */
    availableAt?: Date;
  },
) {
  return tx.outboundMessageJob.create({
    data: {
      organizationId: input.organizationId,
      businessId: input.businessId,
      channelId: input.channelId,
      conversationId: input.conversationId,
      messageId: input.messageId,
      idempotencyKey: input.idempotencyKey,
      ...(input.payload !== undefined ? { payload: input.payload as Prisma.InputJsonValue } : {}),
      ...(input.availableAt ? { availableAt: input.availableAt } : {}),
    },
  });
}
