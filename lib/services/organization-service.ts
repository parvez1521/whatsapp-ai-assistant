import type { DatabaseTransaction } from "@/lib/database/client";
import type { TenantContext } from "@/lib/database/tenant-authorization";
import { createTenantAuditLog } from "@/lib/services/audit-service";
import { mayAssignRole } from "@/lib/tenant/authorization";
import type { AssignableOrganizationRole } from "@/lib/validation/organization";

export class OrganizationMemberError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export async function updateOrganizationName(tx: DatabaseTransaction, context: TenantContext, name: string) {
  const organization = await tx.organization.update({ where: { id: context.organizationId }, data: { name } });
  await createTenantAuditLog(tx, {
    action: "organization.updated", businessId: context.businessId, entityId: organization.id,
    entityType: "organization", payload: { name }, userId: context.userId,
  });
  return organization;
}

export async function listOrganizationMembers(tx: DatabaseTransaction, context: TenantContext) {
  return tx.organizationMember.findMany({
    where: { organizationId: context.organizationId },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    select: { id: true, role: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
  });
}

export async function addOrganizationMember(tx: DatabaseTransaction, context: TenantContext, input: { email: string; role: AssignableOrganizationRole }) {
  if (!mayAssignRole(context.role, input.role)) throw new OrganizationMemberError("You cannot assign that role.", 403);
  const [user] = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT id FROM public.lookup_user_id_by_email(${input.email.toLowerCase()})
  `);
  if (!user) throw new OrganizationMemberError("That email does not belong to a registered account.", 404);
  const existing = await tx.organizationMember.findUnique({ where: { organizationId_userId: { organizationId: context.organizationId, userId: user.id } }, select: { id: true } });
  if (existing) throw new OrganizationMemberError("This user is already a member.", 409);
  const member = await tx.organizationMember.create({
    data: { organizationId: context.organizationId, userId: user.id, role: input.role },
    select: { id: true, role: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
  });
  await createTenantAuditLog(tx, { action: "organization.member_added", businessId: context.businessId, entityId: member.id, entityType: "organizationMember", payload: { role: input.role }, userId: context.userId });
  return member;
}

export async function updateOrganizationMember(tx: DatabaseTransaction, context: TenantContext, memberId: string, role: AssignableOrganizationRole) {
  if (!mayAssignRole(context.role, role)) throw new OrganizationMemberError("You cannot assign that role.", 403);
  const target = await tx.organizationMember.findFirst({ where: { id: memberId, organizationId: context.organizationId }, select: { id: true, role: true, userId: true } });
  if (!target) throw new OrganizationMemberError("Organization member not found.", 404);
  if (target.role === "OWNER") throw new OrganizationMemberError("Owner access cannot be changed here.", 409);
  if (target.userId === context.userId) throw new OrganizationMemberError("You cannot change your own role.", 409);
  if (target.role === "ADMIN" && context.role !== "OWNER") throw new OrganizationMemberError("Only an owner can change an admin role.", 403);
  const member = await tx.organizationMember.update({
    where: { id: target.id }, data: { role },
    select: { id: true, role: true, createdAt: true, user: { select: { id: true, name: true, email: true } } },
  });
  await createTenantAuditLog(tx, { action: "organization.member_role_changed", businessId: context.businessId, entityId: member.id, entityType: "organizationMember", payload: { from: target.role, to: role }, userId: context.userId });
  return member;
}

export async function removeOrganizationMember(tx: DatabaseTransaction, context: TenantContext, memberId: string) {
  const target = await tx.organizationMember.findFirst({ where: { id: memberId, organizationId: context.organizationId }, select: { id: true, role: true, userId: true } });
  if (!target) throw new OrganizationMemberError("Organization member not found.", 404);
  if (target.role === "OWNER") {
    const owners = await tx.organizationMember.count({ where: { organizationId: context.organizationId, role: "OWNER" } });
    if (owners <= 1) throw new OrganizationMemberError("The last owner cannot be removed.", 409);
    throw new OrganizationMemberError("Owner access must be transferred before removal.", 409);
  }
  if (target.userId === context.userId) throw new OrganizationMemberError("Ask an owner to remove your access.", 409);
  if (target.role === "ADMIN" && context.role !== "OWNER") throw new OrganizationMemberError("Only an owner can remove an admin.", 403);
  await tx.organizationMember.delete({ where: { id: target.id } });
  await createTenantAuditLog(tx, { action: "organization.member_removed", businessId: context.businessId, entityId: target.id, entityType: "organizationMember", userId: context.userId });
}
import { Prisma } from "@/generated/prisma/client";
