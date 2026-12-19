import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";

import { authOptions } from "@/lib/auth/config";
import { withVerifiedUserContext } from "@/lib/database/user-context";
import { withTenantContext } from "@/lib/database/tenant-context";
import { hasPermission, type Permission } from "@/lib/tenant/authorization";

export async function getCurrentSession() {
  return getServerSession(authOptions);
}

export async function requireCurrentSession() {
  const session = await getCurrentSession();
  if (!session?.user?.id || !session.user.organizationId) redirect("/sign-in");
  const membership = await withVerifiedUserContext(session.user.id, (tx) => tx.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: session.user.organizationId!, userId: session.user.id } },
    select: { organizationId: true, role: true },
  }));
  if (!membership) redirect("/sign-in");
  session.user.organizationId = membership.organizationId;
  session.user.role = membership.role;
  return session;
}

export async function requireCurrentBusiness() {
  const data = await withTenantContext({}, async (tx, context) => {
    const business = await tx.business.findFirst({
      where: { id: context.businessId, organizationId: context.organizationId },
      include: {
        organization: { select: { name: true } }, botSetting: true,
        faqs: { orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] },
      },
    });
    return business ? { business, context } : null;
  });
  if (!data) redirect("/sign-in");
  const session = await getCurrentSession();
  if (!session?.user) redirect("/sign-in");
  session.user.organizationId = data.context.organizationId;
  session.user.businessId = data.context.businessId;
  session.user.role = data.context.role;
  return { session, business: data.business };
}

export async function requirePermission(permission: Permission) {
  const session = await requireCurrentSession();
  if (!hasPermission(session.user.role, permission)) redirect("/dashboard");
  return session;
}
