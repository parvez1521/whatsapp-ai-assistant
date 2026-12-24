import { z } from "zod";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/config";
import { generateReceptionistDecision } from "@/lib/ai/receptionist";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withApiTenantContext } from "@/lib/tenant/api";
import { createSessionAIStorage } from "@/lib/ai/services/session-ai-storage";
import { checkRateLimit } from "@/lib/rate-limit";
import { env } from "@/lib/env";

const inputSchema = z.object({ message: z.string().trim().min(1).max(3000), history: z.array(z.object({ role: z.enum(["customer", "assistant"]), content: z.string().trim().min(1).max(2000) })).max(24).optional() });

export async function POST(request: Request) {
  const authSession = await getServerSession(authOptions);
  if (!authSession?.user?.id || !authSession.user.organizationId) return jsonError("Unauthorized.", 401);
  const limit = await checkRateLimit({ key: `organization:ai-playground:${authSession.user.organizationId}`, max: env.RATE_LIMIT_MAX_ORGANIZATION_ACTIONS, windowMs: env.RATE_LIMIT_WINDOW_MS });
  if (!limit.success) return jsonError("Workspace AI test rate limit reached.", 429);
  const parsed = inputSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Enter a test message up to 3,000 characters.", 422);
  const tenant = await withApiTenantContext("manageKnowledge", async (tx, context) => ({
    context,
    business: await tx.business.findFirst({ where: { id: context.businessId, organizationId: context.organizationId }, include: { botSetting: true } }),
  }));
  if (tenant.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (tenant.kind === "forbidden") return jsonError("Forbidden.", 403);
  const business = tenant.value.business;
  if (!business) return jsonError("Business not found.", 404);
  try {
    const decision = await generateReceptionistDecision({
      businessId: business.id, organizationId: business.organizationId, businessName: business.name, businessCategory: business.category,
      location: business.location, customerName: "Test customer", customerPhone: "+910000000000", customerMessage: parsed.data.message,
      openingHours: business.botSetting?.openingHours, servicesOffered: business.botSetting?.servicesOffered, pricingNotes: business.botSetting?.pricingNotes,
      toneOfVoice: business.botSetting?.toneOfVoice, businessDescription: business.botSetting?.businessDescription,
      responseLanguage: business.botSetting?.responseLanguage, responseStyle: business.botSetting?.responseStyle,
      customInstructions: business.botSetting?.customInstructions, greetingMessage: business.botSetting?.greetingMessage,
      escalationMessage: business.botSetting?.escalationMessage ?? "A team member will help you shortly.", fallbackMessage: business.botSetting?.fallbackMessage,
      maxResponseLength: business.botSetting?.maxResponseLength, recentMessages: parsed.data.history ?? [], source: "PLAYGROUND",
    }, createSessionAIStorage(tenant.value.context));
    return jsonOk({ ...decision, sources: decision.sources?.map(({ id, title, sourceType, category }) => ({ id, title, sourceType, category })) });
  } catch { return jsonError("The AI test could not be completed. Check provider setup and try again.", 503); }
}
