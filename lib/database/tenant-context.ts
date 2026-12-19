import { getServerSession } from "next-auth";
import { Prisma } from "@/generated/prisma/client";

import { authOptions } from "@/lib/auth/config";
import { prisma } from "@/lib/db";
import type { DatabaseTransaction } from "@/lib/database/client";
import { TenantContextError, type TenantContext } from "@/lib/database/tenant-authorization";

export type TenantContextOptions = Readonly<{
  /** Workspace selection is untrusted input until the live membership query succeeds. */
  requestedOrganizationId?: string;
  /** Trusted server-side operation label consumed by narrow RLS policies. */
  requestContext?: string;
}>;

export async function setTransactionContext(
  tx: DatabaseTransaction,
  context: { userId?: string; organizationId?: string; businessId?: string; channelId?: string; role?: string },
  requestContext = "tenant",
) {
  const userId = context.userId ?? "";
  const organizationId = context.organizationId ?? "";
  const businessId = context.businessId ?? "";
  const channelId = context.channelId ?? "";
  const role = context.role ?? "";
  await tx.$queryRaw(Prisma.sql`SELECT
    set_config('app.current_user_id', ${userId}, true),
    set_config('app.current_organization_id', ${organizationId}, true),
    set_config('app.current_business_id', ${businessId}, true),
    set_config('app.current_channel_id', ${channelId}, true),
    set_config('app.current_role', ${role}, true),
    set_config('app.request_context', ${requestContext}, true),
    set_config('app.user_id', ${userId}, true),
    set_config('app.organization_id', ${organizationId}, true),
    set_config('app.business_id', ${businessId}, true)`);
}

/** Resolve a selected organization only after finding a live membership, then fetch its business under that scope. */
export async function resolveVerifiedOrganization(tx: DatabaseTransaction, userId: string, organizationId: string) {
  const membership = await tx.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
    select: { organizationId: true, role: true },
  });
  if (!membership) return null;
  await setTransactionContext(tx, { userId, organizationId: membership.organizationId, role: membership.role });
  const [organization, business] = await Promise.all([
    tx.organization.findUnique({ where: { id: membership.organizationId }, select: { name: true } }),
    tx.business.findUnique({ where: { organizationId: membership.organizationId }, select: { id: true, name: true } }),
  ]);
  if (!organization || !business) return null;
  return { ...membership, organization: { name: organization.name, business } };
}

/**
 * Starts one bounded interactive transaction from a verified Auth.js session,
 * rechecks membership inside it, then runs tenant work with the same tx client.
 */
export async function withTenantContext<T>(
  options: TenantContextOptions,
  operation: (tx: DatabaseTransaction, context: TenantContext) => Promise<T>,
): Promise<T | null> {
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  const requestedOrganizationId = options.requestedOrganizationId ?? session?.user?.organizationId;
  if (!userId || !requestedOrganizationId) return null;

  return prisma.$transaction(async (tx) => {
    await setTransactionContext(tx, { userId });

    const user = await tx.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) return null;

    const membership = await tx.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: requestedOrganizationId, userId } },
      select: { organizationId: true, role: true },
    });
    if (!membership) return null;
    await setTransactionContext(tx, { userId, organizationId: membership.organizationId, role: membership.role });
    const business = await tx.business.findUnique({ where: { organizationId: membership.organizationId }, select: { id: true } });
    if (!business) return null;

    const context: TenantContext = {
      userId,
      organizationId: membership.organizationId,
      businessId: business.id,
      role: membership.role,
    };
    await setTransactionContext(tx, context, options.requestContext ?? "tenant");
    return operation(tx, context);
  }, { maxWait: 5_000, timeout: 15_000 });
}

/** Auth callback/bootstrap access. The caller must pass an ID from a just-verified credential or signed token. */
export async function withVerifiedUserContext<T>(
  verifiedUserId: string,
  operation: (tx: DatabaseTransaction) => Promise<T>,
): Promise<T | null> {
  if (!verifiedUserId) return null;
  return prisma.$transaction(async (tx) => {
    await setTransactionContext(tx, { userId: verifiedUserId }, "user");
    const user = await tx.user.findUnique({ where: { id: verifiedUserId }, select: { id: true } });
    if (!user) return null;
    return operation(tx);
  }, { maxWait: 5_000, timeout: 10_000 });
}

/** Creates the first workspace under server-generated identifiers and a transaction-local signup context. */
export async function withSignupContext<T>(context: { userId: string; organizationId: string; businessId: string }, operation: (tx: DatabaseTransaction) => Promise<T>) {
  if (!context.userId || !context.organizationId || !context.businessId) return null;
  return prisma.$transaction(async (tx) => {
    await setTransactionContext(tx, { ...context, role: "OWNER" }, "signup");
    return operation(tx);
  }, { maxWait: 5_000, timeout: 15_000 });
}

export function assertTenantContext(value: TenantContext | null): asserts value is TenantContext {
  if (!value) throw new TenantContextError();
}

