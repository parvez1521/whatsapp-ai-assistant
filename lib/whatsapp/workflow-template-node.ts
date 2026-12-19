import type { DatabaseTransaction } from "@/lib/database/client";
import { enqueueOutboundMessage } from "@/lib/queue/outbound-outbox";
import { checkTemplateSendEligibility } from "@/lib/whatsapp/template-eligibility";
import {
  TemplateParameterError,
  validateAndBuildTemplateComponents,
  type SuppliedTemplateParams,
} from "@/lib/whatsapp/template-validator";

export class WorkflowTemplateNodeError extends Error {
  constructor(message: string, readonly reason: string) {
    super(message);
    this.name = "WorkflowTemplateNodeError";
  }
}

export type SendTemplateNodeConfig = {
  templateId: string;
  bodyParams?: string[];
  headerTextParam?: string;
  headerMediaLink?: string;
  buttonUrlParams?: Array<{ index: number; text: string }>;
};

export function resolveTemplateContextVariables(
  value: string,
  variables: Record<string, string>,
): string {
  return value.replace(/\{\{(\w+)\}\}/g, (_, key: string) => variables[key] ?? "");
}

export function buildSuppliedParamsFromConfig(
  config: SendTemplateNodeConfig,
  variables: Record<string, string>,
  headerFormat?: string,
): SuppliedTemplateParams {
  let header: SuppliedTemplateParams["header"] = null;
  if (config.headerTextParam) {
    header = {
      type: "text",
      text: resolveTemplateContextVariables(config.headerTextParam, variables),
    };
  } else if (config.headerMediaLink) {
    const fmt = (headerFormat || "IMAGE").toLowerCase();
    if (fmt === "video" || fmt === "document" || fmt === "image") {
      header = { type: fmt, link: config.headerMediaLink };
    } else {
      header = { type: "image", link: config.headerMediaLink };
    }
  }

  return {
    header,
    body: (config.bodyParams ?? []).map((p) => resolveTemplateContextVariables(p, variables)),
    buttons: (config.buttonUrlParams ?? []).map((b) => ({
      index: b.index,
      subType: "url" as const,
      text: resolveTemplateContextVariables(b.text, variables),
    })),
  };
}

export async function validateSendTemplateNodeForPublish(
  tx: DatabaseTransaction,
  businessId: string,
  config: SendTemplateNodeConfig,
) {
  const template = await tx.whatsAppTemplate.findFirst({
    where: { id: config.templateId, businessId },
    select: { id: true, name: true, language: true, status: true, components: true },
  });
  if (!template) {
    throw new WorkflowTemplateNodeError("Selected WhatsApp template was not found.", "template_not_found");
  }
  if (template.status !== "APPROVED") {
    throw new WorkflowTemplateNodeError(
      `Template "${template.name}" (${template.language}) is ${template.status}; only APPROVED templates can be published.`,
      "template_not_approved",
    );
  }

  const comps = Array.isArray(template.components) ? (template.components as Array<{ type?: string; format?: string }>) : [];
  const headerFormat = comps.find((c) => c.type?.toUpperCase() === "HEADER")?.format;
  const sampleVars: Record<string, string> = {
    customerName: "Customer",
    customerPhone: "+15550000000",
    businessName: "Business",
  };
  const supplied = buildSuppliedParamsFromConfig(config, sampleVars, headerFormat);
  try {
    validateAndBuildTemplateComponents(template.components, supplied);
  } catch (error) {
    if (error instanceof TemplateParameterError) {
      throw new WorkflowTemplateNodeError(error.message, "invalid_template_parameters");
    }
    throw error;
  }
}

export async function executeSendTemplateNode(
  tx: DatabaseTransaction,
  context: { organizationId: string; businessId: string },
  input: {
    channelId: string;
    conversationId: string;
    customerName?: string | null;
    customerPhone: string;
    executionId: string;
    nodeId: string;
    config: SendTemplateNodeConfig;
  },
) {
  const eligibility = await checkTemplateSendEligibility(tx, context, {
    templateId: input.config.templateId,
    customerPhone: input.customerPhone,
  });
  if (!eligibility.eligible) {
    throw new WorkflowTemplateNodeError(eligibility.message, eligibility.reason);
  }

  const comps = Array.isArray(eligibility.template.components)
    ? (eligibility.template.components as Array<{ type?: string; format?: string }>)
    : [];
  const headerFormat = comps.find((c) => c.type?.toUpperCase() === "HEADER")?.format;
  const variables: Record<string, string> = {
    customerName: input.customerName?.trim() || input.customerPhone,
    customerPhone: input.customerPhone,
  };
  const supplied = buildSuppliedParamsFromConfig(input.config, variables, headerFormat);
  validateAndBuildTemplateComponents(eligibility.template.components, supplied);

  const message = await tx.message.create({
    data: {
      businessId: context.businessId,
      conversationId: input.conversationId,
      whatsappChannelId: input.channelId,
      direction: "OUTBOUND",
      role: "ASSISTANT",
      content: `[Template: ${eligibility.template.name} (${eligibility.template.language})]`,
      deliveryStatus: "PENDING",
      metadata: {
        automationExecutionId: input.executionId,
        automationNodeId: input.nodeId,
        templateId: eligibility.template.id,
        templateName: eligibility.template.name,
        language: eligibility.template.language,
      },
    },
  });

  await enqueueOutboundMessage(tx, {
    organizationId: context.organizationId,
    businessId: context.businessId,
    channelId: input.channelId,
    conversationId: input.conversationId,
    messageId: message.id,
    idempotencyKey: `automation-template:${input.executionId}:${input.nodeId}`,
    payload: {
      kind: "template",
      templateId: eligibility.template.id,
      templateName: eligibility.template.name,
      language: eligibility.template.language,
      params: supplied,
    },
  });

  return {
    queued: true,
    messageId: message.id,
    templateId: eligibility.template.id,
    templateName: eligibility.template.name,
    language: eligibility.template.language,
  };
}
