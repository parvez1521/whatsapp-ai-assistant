import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";

if (!env.WORKER_DATABASE_URL) throw new Error("WORKER_DATABASE_URL is required for worker database access.");
const adapter = new PrismaPg({
  connectionString: env.WORKER_DATABASE_URL,
  max: env.WORKER_DATABASE_POOL_MAX,
  idleTimeoutMillis: 300_000,
  connectionTimeoutMillis: 5_000,
});
const globalForWorkerPrisma = globalThis as unknown as { workerPrisma?: PrismaClient };
export const workerPrisma = globalForWorkerPrisma.workerPrisma ?? new PrismaClient({
  adapter,
  log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
});
if (process.env.NODE_ENV !== "production") globalForWorkerPrisma.workerPrisma = workerPrisma;
