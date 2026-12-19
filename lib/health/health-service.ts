import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";

const WORKER_STALE_MS = 3 * 60_000;

export type HealthCheckResult = {
  status: "ok" | "degraded" | "unhealthy";
  database: "ok" | "error";
  worker: {
    status: "ok" | "stale" | "missing" | "unknown";
    activeWorkers: number;
    latestLastSeenAt: string | null;
  };
  timestamp: string;
};

export async function checkSystemHealth(now = new Date()): Promise<HealthCheckResult> {
  const timestamp = now.toISOString();
  try {
    await prisma.$queryRaw(Prisma.sql`SELECT 1`);
  } catch {
    return {
      status: "unhealthy",
      database: "error",
      worker: {
        status: "unknown",
        activeWorkers: 0,
        latestLastSeenAt: null,
      },
      timestamp,
    };
  }

  try {
    const workers = await prisma.workerHeartbeat.findMany({
      orderBy: { lastSeenAt: "desc" },
      take: 5,
      select: { status: true, lastSeenAt: true },
    });
    const activeWorkers = workers.filter(
      (worker) => worker.status === "RUNNING" && now.getTime() - worker.lastSeenAt.getTime() <= WORKER_STALE_MS,
    ).length;
    const latestLastSeenAt = workers[0]?.lastSeenAt ? workers[0].lastSeenAt.toISOString() : null;
    const workerStatus =
      activeWorkers > 0 ? "ok" : workers.length > 0 ? "stale" : "missing";

    return {
      status: activeWorkers > 0 ? "ok" : "degraded",
      database: "ok",
      worker: {
        status: workerStatus,
        activeWorkers,
        latestLastSeenAt,
      },
      timestamp,
    };
  } catch {
    return {
      status: "degraded",
      database: "ok",
      worker: {
        status: "unknown",
        activeWorkers: 0,
        latestLastSeenAt: null,
      },
      timestamp,
    };
  }
}
