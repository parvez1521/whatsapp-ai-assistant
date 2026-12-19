import { jsonError, jsonOk } from "@/lib/http/response";
import { requireApiSession } from "@/lib/tenant/api";
import { isOperationsAdmin } from "@/lib/queue/operations";
import { withVerifiedUserContext, setTransactionContext } from "@/lib/database/tenant-context";

export async function GET() {
  const session = await requireApiSession();
  if (!session) return jsonError("Unauthorized.", 401);
  if (!isOperationsAdmin(session.user.id)) return jsonError("Forbidden.", 403);
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const data = await withVerifiedUserContext(session.user.id, async (tx) => {
    await setTransactionContext(tx, { userId: session.user.id }, "operations");
    const [webhook, outbound, delivery, duplicateEvents, ai, workers, pendingWebhook, pendingOutbound, retryableWebhooks, retryableOutbound] = await Promise.all([
      tx.webhookEvent.groupBy({ by: ["status"], where: { receivedAt: { gte: since } }, _count: { _all: true } }),
      tx.outboundMessageJob.groupBy({ by: ["status"], where: { createdAt: { gte: since } }, _count: { _all: true } }),
      tx.message.groupBy({ by: ["deliveryStatus"], where: { direction: "OUTBOUND", createdAt: { gte: since } }, _count: { _all: true } }),
      tx.webhookEvent.aggregate({ where: { receivedAt: { gte: since } }, _sum: { duplicateCount: true } }),
      tx.aIUsageRecord.groupBy({ by: ["status", "errorCode"], where: { createdAt: { gte: since } }, _count: { _all: true } }),
      tx.workerHeartbeat.findMany({ orderBy: { lastSeenAt: "desc" }, take: 10, select: { workerId: true, status: true, startedAt: true, lastSeenAt: true, lastSuccessAt: true } }),
      tx.webhookEvent.count({ where: { status: { in: ["PENDING", "FAILED", "PROCESSING"] } } }),
      tx.outboundMessageJob.count({ where: { status: { in: ["QUEUED", "PROCESSING"] } } }),
      tx.webhookEvent.findMany({ where: { status: { in: ["FAILED", "DEAD_LETTER"] }, payloadCiphertext: { not: null } }, orderBy: { receivedAt: "desc" }, take: 50, select: { id: true, status: true, attempts: true, lastErrorCode: true, receivedAt: true } }),
      tx.outboundMessageJob.findMany({ where: { status: { in: ["FAILED", "DEAD_LETTER"] } }, orderBy: { createdAt: "desc" }, take: 50, select: { id: true, status: true, attempts: true, lastErrorCode: true, createdAt: true } }),
    ]);
    return { webhook, outbound, delivery, duplicateEvents, ai, workers, pendingWebhook, pendingOutbound, retryableWebhooks, retryableOutbound };
  });
  if (!data) return jsonError("Unauthorized.", 401);
  const { webhook, outbound, delivery, duplicateEvents, ai, workers, pendingWebhook, pendingOutbound, retryableWebhooks, retryableOutbound } = data;
  const workersWithState = workers.map((worker) => ({ ...worker, running: worker.status === "RUNNING" && worker.lastSeenAt.getTime() > Date.now() - 3 * 60_000 }));
  return jsonOk({ since, webhook, outbound, delivery, duplicateCount: duplicateEvents._sum.duplicateCount ?? 0, ai, workers: workersWithState, queueDepth: { webhook: pendingWebhook, outbound: pendingOutbound }, retryable: { webhooks: retryableWebhooks, outbound: retryableOutbound } });
}
