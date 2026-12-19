import { z } from "zod";
import { generateReceptionistDecision } from "@/lib/ai/receptionist";
import { createSessionAIStorage } from "@/lib/ai/services/session-ai-storage";
import { simulateWorkflow } from "@/lib/automation/simulation";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";

const inputSchema = z.object({ definition: z.unknown(), message: z.string().trim().min(1).max(3000) }).strict();

export async function POST(request: Request, { params }: { params: Promise<{ workflowId: string }> }) {
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter a test message and valid workflow draft.", 422, { issues: parsed.error.flatten() });
  const { workflowId } = await params;
  const tenant = await withApiTenantContext("manageAutomations", async (tx, context) => ({
    context,
    workflow: await tx.automationWorkflow.findFirst({ where: { id: workflowId, businessId: context.businessId, organizationId: context.organizationId }, select: { id: true } }),
    business: await tx.business.findFirst({ where: { id: context.businessId, organizationId: context.organizationId }, include: { botSetting: true } }),
  }));
  if (tenant.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (tenant.kind === "forbidden") return jsonError("Forbidden.", 403);
  if (!tenant.value.workflow || !tenant.value.business) return jsonError("Workflow not found.", 404);

  try {
    const business = tenant.value.business;
    const simulation = await simulateWorkflow({
      definition: parsed.data.definition,
      message: parsed.data.message,
      generateReply: async () => {
        const decision = await generateReceptionistDecision({
          businessId: business.id, organizationId: business.organizationId, businessName: business.name, businessCategory: business.category,
          location: business.location, customerName: "Simulation customer", customerPhone: "+910000000000", customerMessage: parsed.data.message,
          openingHours: business.botSetting?.openingHours, servicesOffered: business.botSetting?.servicesOffered, pricingNotes: business.botSetting?.pricingNotes,
          toneOfVoice: business.botSetting?.toneOfVoice, businessDescription: business.botSetting?.businessDescription,
          responseLanguage: business.botSetting?.responseLanguage, responseStyle: business.botSetting?.responseStyle,
          customInstructions: business.botSetting?.customInstructions, greetingMessage: business.botSetting?.greetingMessage,
          escalationMessage: business.botSetting?.escalationMessage ?? "A team member will help you shortly.", fallbackMessage: business.botSetting?.fallbackMessage,
          maxResponseLength: business.botSetting?.maxResponseLength, recentMessages: [], source: "PLAYGROUND",
        }, createSessionAIStorage(tenant.value.context));
        return { replyText: decision.replyText, sources: (decision.sources ?? []).filter((source) => decision.sourceChunkIds?.includes(source.id)).map((source) => ({ id: source.id, title: source.title, sourceType: source.sourceType, ...(typeof source.score === "number" ? { score: source.score } : {}) })) };
      },
    });
    return jsonOk({ simulated: true, ...simulation });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Simulation could not be completed.", 422);
  }
}
