import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";

const isWorker = process.env.WORKER_PROCESS === "true";
const connectionString = isWorker ? env.WORKER_DATABASE_URL : env.DATABASE_URL;
const poolMax = isWorker ? env.WORKER_DATABASE_POOL_MAX : env.DATABASE_POOL_MAX;
if (!connectionString) throw new Error("WORKER_DATABASE_URL is required for the worker process.");
const adapter = new PrismaPg({
  connectionString,
  max: poolMax,
  idleTimeoutMillis: 300_000,
  connectionTimeoutMillis: 5_000,
});

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    adapter,
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
