import { z } from "zod";
import { env } from "@/lib/env";
import { getRequestId, getRequestIp, parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import {
  getOnboardingState,
  ONBOARDING_STEP_KEYS,
  updateOnboardingStep,
} from "@/lib/onboarding/onboarding-service";
import { checkRateLimit } from "@/lib/rate-limit";
import { withApiTenantContext } from "@/lib/tenant/api";

const updateSchema = z.object({
  step: z.enum(ONBOARDING_STEP_KEYS),
  action: z.enum(["complete", "skip", "reopen"]),
  note: z.string().trim().max(300).nullable().optional(),
});

export async function GET() {
  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) =>
    getOnboardingState(tx, context),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403);
  return jsonOk(result.value);
}

export async function PATCH(request: Request) {
  const requestId = getRequestId(request);
  const ip = getRequestIp(request);
  const rateLimit = await checkRateLimit({
    key: `onboarding:${ip}`,
    max: env.RATE_LIMIT_MAX_ORGANIZATION_ACTIONS,
    windowMs: env.RATE_LIMIT_WINDOW_MS,
  });
  if (!rateLimit.success) {
    return jsonError("Too many onboarding update requests.", 429, undefined, requestId);
  }

  const body = await parseJsonBody(request);
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("Invalid onboarding update payload.", 422, {
      issues: parsed.error.flatten(),
    }, requestId);
  }

  const result = await withApiTenantContext("manageBusinessSettings", (tx, context) =>
    updateOnboardingStep(tx, context, parsed.data),
  );
  if (result.kind === "unauthenticated") return jsonError("Unauthorized.", 401, undefined, requestId);
  if (result.kind === "forbidden") return jsonError("Forbidden.", 403, undefined, requestId);
  return jsonOk(result.value, undefined, requestId);
}
