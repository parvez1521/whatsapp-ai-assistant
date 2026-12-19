import { getServerSession } from "next-auth";

import { authOptions } from "@/lib/auth/config";
import { jsonError, jsonOk } from "@/lib/http/response";
import { withVerifiedUserContext } from "@/lib/database/user-context";
import { resolveVerifiedOrganization } from "@/lib/database/tenant-context";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return jsonError("Unauthorized.", 401);

  const memberships = await withVerifiedUserContext(session.user.id, async (tx) => {
    const memberships = await tx.organizationMember.findMany({
      where: { userId: session.user.id }, orderBy: { createdAt: "asc" }, select: { organizationId: true },
    });
    const resolved = [];
    for (const membership of memberships) {
      const item = await resolveVerifiedOrganization(tx, session.user.id, membership.organizationId);
      if (item) resolved.push(item);
    }
    return resolved;
  });

  return jsonOk(
    (memberships ?? []).map((membership) => ({
      organizationId: membership.organizationId,
      role: membership.role,
      name: membership.organization.name,
      businessName: membership.organization.business.name,
    })),
  );
}
