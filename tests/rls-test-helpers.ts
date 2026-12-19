import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "@/lib/db";
import { setTransactionContext, withSignupContext } from "@/lib/database/tenant-context";
import { workerPrisma } from "@/lib/database/worker-db";
import type { DatabaseTransaction } from "@/lib/database/client";
import type { OrganizationRole } from "@/generated/prisma/client";

export type RlsFixtureContext = { userId: string; organizationId: string; businessId: string; role: OrganizationRole; channelId?: string };
let migrator: PrismaClient | null = null;

function getMigrator() {
  const connectionString = process.env.MIGRATION_TEST_DATABASE_URL;
  if (!connectionString) throw new Error("MIGRATION_TEST_DATABASE_URL is required to clean RLS fixtures.");
  migrator ??= new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 1 }) });
  return migrator;
}

export const fixturePrisma = getMigrator;

export async function tenantTransaction<T>(context: RlsFixtureContext, operation: (tx: DatabaseTransaction) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    await setTransactionContext(tx, context);
    return operation(tx);
  });
}

export async function workerTransaction<T>(context: RlsFixtureContext, operation: (tx: DatabaseTransaction) => Promise<T>) {
  return workerPrisma.$transaction(async (tx) => {
    await setTransactionContext(tx, context, "worker");
    return operation(tx);
  });
}

export async function seedUser(input: { id: string; email: string; name?: string }) {
  const dummyOrg = randomUUID();
  const dummyBusiness = randomUUID();
  return withSignupContext({ userId: input.id, organizationId: dummyOrg, businessId: dummyBusiness }, (tx) => tx.user.create({
    data: { id: input.id, email: input.email, name: input.name ?? null, passwordHash: "synthetic-test-password-hash" },
  }));
}

export async function seedWorkspace(input: { userId: string; email: string; organizationId: string; businessId: string; name: string }) {
  return withSignupContext({ userId: input.userId, organizationId: input.organizationId, businessId: input.businessId }, async (tx) => {
    const user = await tx.user.create({ data: { id: input.userId, email: input.email, name: input.name, passwordHash: "synthetic-test-password-hash" } });
    const organization = await tx.organization.create({ data: { id: input.organizationId, name: input.name } });
    await tx.organizationMember.create({ data: { organizationId: organization.id, userId: user.id, role: "OWNER" } });
    const business = await tx.business.create({
      data: {
        id: input.businessId, organizationId: organization.id, name: input.name, category: "Test",
        botSetting: { create: { escalationMessage: "A teammate will follow up.", toneOfVoice: "Warm" } },
      },
    });
    return { user, organization, business };
  });
}

export async function addFixtureMember(context: RlsFixtureContext, userId: string, role: OrganizationRole) {
  return tenantTransaction(context, (tx) => tx.organizationMember.create({ data: { organizationId: context.organizationId, userId, role } }));
}

export async function cleanupOrganizations(organizationIds: string[], userIds: string[] = []) {
  const db = getMigrator();
  const [members, businesses] = await Promise.all([
    organizationIds.length
      ? db.organizationMember.findMany({ where: { organizationId: { in: organizationIds } }, select: { userId: true } })
      : Promise.resolve([]),
    organizationIds.length
      ? db.business.findMany({ where: { organizationId: { in: organizationIds } }, select: { id: true } })
      : Promise.resolve([]),
  ]);
  const fixtureUserIds = [...new Set([...userIds, ...members.map((member) => member.userId)])];
  if (organizationIds.length || fixtureUserIds.length) {
    await db.auditLog.deleteMany({ where: {
      OR: [
        ...(businesses.length ? [{ businessId: { in: businesses.map((business) => business.id) } }] : []),
        ...(fixtureUserIds.length ? [{ userId: { in: fixtureUserIds } }] : []),
      ],
    } });
  }
  if (organizationIds.length) await db.organization.deleteMany({ where: { id: { in: organizationIds } } });
  if (fixtureUserIds.length) await db.user.deleteMany({ where: { id: { in: fixtureUserIds } } });
  await db.$disconnect();
  migrator = null;
}
