import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { withSignupContext } from "@/lib/database/tenant-context";
import { env } from "@/lib/env";
import { hashPassword } from "@/lib/auth/password";
import { getRequestIp, parseJsonBody } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { logger } from "@/lib/logging/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { createTenantAuditLog } from "@/lib/services/audit-service";
import { BetaInviteError, validateAndRedeemBetaInvite } from "@/lib/beta/invite-service";
import { signUpSchema } from "@/lib/validation/auth";

export async function POST(request: Request) {
  const ip = getRequestIp(request);
  const rateLimit = await checkRateLimit({
    key: `signup:${ip}`,
    max: env.RATE_LIMIT_MAX_AUTH_ATTEMPTS,
    windowMs: env.RATE_LIMIT_WINDOW_MS,
  });

  if (!rateLimit.success) {
    return jsonError("Too many sign-up attempts. Please wait and try again.", 429);
  }

  try {
    const body = await parseJsonBody(request);
    const parsed = signUpSchema.safeParse(body);

    if (!parsed.success) {
      return jsonError("Invalid sign-up payload.", 422, {
        issues: parsed.error.flatten(),
      });
    }

    const email = parsed.data.email.toLowerCase();
    const [existingUser] = await prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT id FROM public.lookup_user_id_by_email(${email})
    `);

    if (existingUser) {
      return jsonError("An account already exists for that email.", 409);
    }

    const passwordHash = await hashPassword(parsed.data.password);

    const userId = randomUUID();
    const organizationId = randomUUID();
    const businessId = randomUUID();
    const created = await withSignupContext({ userId, organizationId, businessId }, async (tx) => {
      if (env.BETA_INVITE_GATE_ENABLED === "true") {
        await validateAndRedeemBetaInvite(tx, { code: parsed.data.inviteCode });
      }
      const createdUser = await tx.user.create({
        data: {
          id: userId,
          email,
          name: parsed.data.name,
          passwordHash,
        },
      });

      const organization = await tx.organization.create({
        data: { id: organizationId, name: parsed.data.businessName },
      });

      await tx.organizationMember.create({
        data: {
          organizationId: organization.id,
          userId: createdUser.id,
          role: "OWNER",
        },
      });

      const createdBusiness = await tx.business.create({
        data: {
          id: businessId,
          organizationId: organization.id,
          name: parsed.data.businessName,
          category: parsed.data.businessCategory,
          timezone: parsed.data.timezone,
          botSetting: {
            create: {
              escalationMessage:
                "Thanks for reaching out. A team member will follow up shortly with the right details.",
              toneOfVoice: "Professional, warm, and concise",
            },
          },
        },
      });

      await createTenantAuditLog(tx, {
        action: "workspace.created",
        businessId: createdBusiness.id,
        entityId: createdBusiness.id,
        entityType: "business",
        payload: { category: createdBusiness.category, ownerEmail: createdUser.email },
        userId: createdUser.id,
      });

      return { business: createdBusiness, user: createdUser };
    });
    if (!created) throw new Error("Could not initialize the signup transaction.");

    return jsonOk({
      ok: true,
      businessId: created.business.id,
      email: created.user.email,
    });
  } catch (error) {
    if (error instanceof BetaInviteError) {
      return jsonError(error.message, error.statusCode);
    }
    logger.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Failed to sign up new workspace.");
    return jsonError("We could not create the account. Please try again.", 500);
  }
}
