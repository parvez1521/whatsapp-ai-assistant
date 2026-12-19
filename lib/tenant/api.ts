import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth/config";
import { withTenantContext } from "@/lib/database/tenant-context";
import { resolveVerifiedOrganization } from "@/lib/database/tenant-context";
import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantContext } from "@/lib/database/tenant-authorization";
import { hasPermission, type Permission } from "@/lib/tenant/authorization";
import { withVerifiedUserContext } from "@/lib/database/user-context";

export type ApiTenantResult<T> =
  | { kind: "ok"; value: T; context: TenantContext }
  | { kind: "unauthenticated" }
  | { kind: "forbidden" };

/** Runs the complete API database operation inside the live-membership transaction. */
export async function withApiTenantContext<T>(
  permission: Permission | undefined,
  operation: (tx: DatabaseTransaction, context: TenantContext) => Promise<T>,
  requestContext = "tenant",
): Promise<ApiTenantResult<T>> {
  const result = await withTenantContext({ requestContext }, async (tx, context) => {
    if (permission && !hasPermission(context.role, permission)) return { kind: "forbidden" as const };
    return { kind: "ok" as const, value: await operation(tx, context), context };
  });
  return result ?? { kind: "unauthenticated" };
}

export async function resolveOrganizationContext(tx: DatabaseTransaction, userId: string, organizationId: string) {
  return resolveVerifiedOrganization(tx, userId, organizationId);
}

export async function requireApiSession() {
  const authSession = await getServerSession(authOptions);

  if (!authSession?.user?.id || !authSession.user.organizationId) {
    return null;
  }

  const membership = await withVerifiedUserContext(authSession.user.id, (tx) => resolveOrganizationContext(tx, authSession.user.id, authSession.user.organizationId!));

  if (!membership?.organization.business) return null;

  return {
    ...authSession,
    user: {
      ...authSession.user,
      businessId: membership.organization.business.id,
      organizationId: membership.organizationId,
      role: membership.role,
    },
  };
}
