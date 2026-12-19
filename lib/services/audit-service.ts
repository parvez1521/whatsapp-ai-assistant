import { Prisma } from "@/generated/prisma/client";

import { prisma } from "@/lib/db";
import type { DatabaseTransaction } from "@/lib/database/client";

export async function createAuditLog({
  action,
  businessId,
  entityId,
  entityType,
  payload,
  userId,
}: {
  action: string;
  businessId?: string;
  entityId: string;
  entityType: string;
  payload?: Record<string, unknown>;
  userId?: string;
}) {
  return prisma.auditLog.create({
    data: {
      action,
      businessId,
      entityId,
      entityType,
      payload: payload as Prisma.InputJsonValue | undefined,
      userId,
    },
  });
}

export async function createTenantAuditLog(
  tx: DatabaseTransaction,
  {
    action,
    businessId,
    entityId,
    entityType,
    payload,
    userId,
  }: {
    action: string;
    businessId: string;
    entityId: string;
    entityType: string;
    payload?: Record<string, unknown>;
    userId: string;
  },
) {
  return tx.auditLog.create({
    data: {
      action,
      businessId,
      entityId,
      entityType,
      payload: payload as Prisma.InputJsonValue | undefined,
      userId,
    },
  });
}
