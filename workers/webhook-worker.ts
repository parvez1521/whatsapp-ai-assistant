import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import dotenv from "dotenv";

dotenv.config({ path: ".env.worker" });

process.env.WORKER_PROCESS = "true";
const [{ workerPrisma: prisma }, { logger }, { cleanExpiredRateLimitCounters, processOutboundBatch, processWebhookBatch, recoverExpiredWorkflowBatch }, { processDomainEventBatch }, { workerConfig }] = await Promise.all([
  import("@/lib/database/worker-db"),
  import("@/lib/logging/logger"),
  import("@/lib/queue/worker-service"),
  import("@/lib/automation/engine/domain-event-executor"),
  import("@/workers/worker-config"),
]);

let shuttingDown = false;
let lastCleanup = 0;
const workerId = randomUUID();

async function run() {
  while (!shuttingDown) {
    try {
      const [webhooks, outbound, workflowRecovery, domainEvents] = await Promise.all([
        processWebhookBatch(workerConfig.batchSize),
        processOutboundBatch(workerConfig.batchSize),
        recoverExpiredWorkflowBatch(workerConfig.batchSize),
        processDomainEventBatch(workerConfig.batchSize),
      ]);
      const clean = !webhooks.results.some((result) => "failed" in result && result.failed) && !outbound.results.some((result) => result.status === "persistence_error") && !workflowRecovery.results.some((result) => result.status === "recovery_error") && !domainEvents.results.some((result) => result.failed);
      await prisma.workerHeartbeat.upsert({
        where: { workerId },
        create: { workerId, status: "RUNNING", lastSeenAt: new Date(), ...(clean && (webhooks.claimed || outbound.claimed || domainEvents.claimed) ? { lastSuccessAt: new Date() } : {}) },
        update: { status: "RUNNING", lastSeenAt: new Date(), ...(clean && (webhooks.claimed || outbound.claimed || domainEvents.claimed) ? { lastSuccessAt: new Date() } : {}) },
      });
      if (Date.now() - lastCleanup >= workerConfig.cleanupIntervalMs) {
        await cleanExpiredRateLimitCounters(1000);
        lastCleanup = Date.now();
      }
      if (!webhooks.claimed && !outbound.claimed && !workflowRecovery.claimed && !domainEvents.claimed) await delay(workerConfig.pollIntervalMs);
    } catch (error) {
      logger.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Queue worker iteration failed; retrying after a bounded delay.");
      await delay(Math.min(workerConfig.pollIntervalMs * 5, 30_000));
    }
  }
}

function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ signal }, "Queue worker received shutdown request.");
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

run().catch((error) => {
  logger.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Queue worker stopped unexpectedly.");
  void prisma.workerHeartbeat.upsert({ where: { workerId }, create: { workerId, status: "FAILED" }, update: { status: "FAILED", lastSeenAt: new Date() } }).catch(() => undefined);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.workerHeartbeat.updateMany({ where: { workerId }, data: { status: "STOPPING", lastSeenAt: new Date() } }).catch(() => undefined);
  await prisma.$disconnect();
});
