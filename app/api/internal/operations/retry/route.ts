import { z } from "zod";
import { jsonError, jsonOk } from "@/lib/http/response";
import { requireApiSession } from "@/lib/tenant/api";
import { isOperationsAdmin } from "@/lib/queue/operations";
import { setTransactionContext, withVerifiedUserContext } from "@/lib/database/tenant-context";

const requestSchema = z.object({ kind: z.enum(["webhook", "outbound"]), id: z.string().cuid() });

export async function POST(request: Request) {
  const session = await requireApiSession();
  if (!session) return jsonError("Unauthorized.", 401);
  if (!isOperationsAdmin(session.user.id)) return jsonError("Forbidden.", 403);
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("Invalid retry request.", 422);
  const { kind, id } = parsed.data;
  const retried = await withVerifiedUserContext(session.user.id, async (tx) => {
    await setTransactionContext(tx, { userId: session.user.id }, "operations");
    if (kind === "webhook") {
      const event = await tx.webhookEvent.findFirst({ where: { id, status: { in: ["FAILED", "DEAD_LETTER"] }, payloadCiphertext: { not: null } } });
      if (!event) return false;
      await tx.webhookEvent.update({ where: { id }, data: { status: "PENDING", attempts: 0, availableAt: new Date(), lockedAt: null, lastErrorCode: null } });
      const channel = event.channelId ? await tx.whatsAppChannel.findUnique({ where: { id: event.channelId }, select: { businessId: true } }) : null;
      await tx.auditLog.create({ data: {
        businessId: channel?.businessId ?? null, userId: session.user.id,
        action: "operations.webhook.retry", entityType: "webhook_event", entityId: id,
        payload: { attemptsReset: true, channelUnresolved: !event.channelId },
      } });
      return true;
    }
    const job = await tx.outboundMessageJob.findFirst({ where: { id, status: { in: ["FAILED", "DEAD_LETTER"] } } });
    if (!job) return false;
    await tx.outboundMessageJob.update({ where: { id }, data: { status: "QUEUED", attempts: 0, availableAt: new Date(), lockedAt: null, sendStartedAt: null, lastErrorCode: null } });
    await tx.message.update({ where: { id: job.messageId }, data: { deliveryStatus: "PENDING", metadata: { manualRetryBy: session.user.id } } });
    await tx.auditLog.create({ data: { businessId: job.businessId, userId: session.user.id, action: "operations.outbound.retry", entityType: "outbound_message_job", entityId: id, payload: { attemptsReset: true } } });
    return true;
  });
  if (!retried) return jsonError("This job is not eligible for retry.", 409);
  return jsonOk({ retried: true });
}
