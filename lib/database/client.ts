import type { Prisma } from "@/generated/prisma/client";

/** A transaction-scoped Prisma client. Tenant repositories must accept this, never the global client. */
export type DatabaseTransaction = Prisma.TransactionClient;

