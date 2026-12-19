import dotenv from "dotenv";

dotenv.config({ path: ".env.worker" });

process.env.WORKER_PROCESS = "true";
export {};

const { workerPrisma: prisma } = await import("@/lib/database/worker-db");

try {
  const heartbeat = await prisma.workerHeartbeat.findFirst({
    where: { status: "RUNNING", lastSeenAt: { gte: new Date(Date.now() - 45_000) } },
    select: { workerId: true },
  });
  if (!heartbeat) process.exitCode = 1;
} catch {
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
