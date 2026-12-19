import { Prisma } from "@/generated/prisma/client";
import { workerPrisma as prisma } from "@/lib/database/worker-db";
import type { DatabaseTransaction } from "@/lib/database/client";
import type { WorkerTenantContext } from "@/lib/database/tenant-authorization";

export type WorkerLease = { jobId: string; lockedAt: Date };
export type DomainEventWorkerLease = { eventId: string; lockedAt: Date; organizationId: string; businessId: string };

async function setWorkerScope(tx: DatabaseTransaction, context: WorkerTenantContext) {
  await tx.$queryRaw(Prisma.sql`SELECT
    set_config('app.current_user_id', '', true),
    set_config('app.current_organization_id', ${context.organizationId}, true),
    set_config('app.current_business_id', ${context.businessId}, true),
    set_config('app.current_channel_id', ${context.channelId}, true),
    set_config('app.current_role', '', true),
    set_config('app.request_context', 'worker', true),
    set_config('app.user_id', '', true),
    set_config('app.organization_id', ${context.organizationId}, true),
    set_config('app.business_id', ${context.businessId}, true)`);
}

export async function withWorkerDomainEventContext<T>(lease: DomainEventWorkerLease, operation: (tx: DatabaseTransaction, context: WorkerTenantContext, event: NonNullable<Awaited<ReturnType<DatabaseTransaction["domainEvent"]["findFirst"]>>>) => Promise<T>): Promise<T | null> {
  return prisma.$transaction(async (tx) => {
    const context: WorkerTenantContext = { organizationId: lease.organizationId, businessId: lease.businessId, channelId: "" };
    await setWorkerScope(tx, context);
    const event = await tx.domainEvent.findFirst({ where: { eventId: lease.eventId, organizationId: lease.organizationId, businessId: lease.businessId, status: "PROCESSING", lockedAt: lease.lockedAt } });
    if (!event) return null;
    await tx.$queryRaw(Prisma.sql`SELECT
      set_config('app.current_domain_event_id', ${event.eventId}, true),
      set_config('app.current_correlation_id', ${event.correlationId}, true),
      set_config('app.current_causation_id', ${event.causationId ?? ""}, true),
      set_config('app.current_origin_workflow_id', ${event.originWorkflowId ?? ""}, true),
      set_config('app.current_origin_execution_id', ${event.originExecutionId ?? ""}, true),
      set_config('app.current_workflow_depth', ${String(event.workflowDepth)}, true),
      set_config('app.current_workflow_path', ${event.workflowPath.join(",")}, true),
      set_config('app.current_transition_count', ${String(event.transitionCount)}, true)`);
    const scopedEvent = await tx.domainEvent.findFirst({ where: { eventId: lease.eventId, status: "PROCESSING", lockedAt: lease.lockedAt } });
    if (!scopedEvent) return null;
    return operation(tx, context, scopedEvent);
  }, { maxWait: 5_000, timeout: 20_000 });
}

/** phoneNumberId is only a lookup key; tenant IDs are always derived from the persisted channel relation. */
export async function withWorkerChannelContext<T>(phoneNumberId: string, operation: (tx: DatabaseTransaction, context: WorkerTenantContext) => Promise<T>): Promise<T | null> {
  if (!phoneNumberId || phoneNumberId.length > 128) return null;
  return prisma.$transaction(async (tx) => {
    const [channel] = await tx.$queryRaw<Array<{ channel_id: string; business_id: string; organization_id: string }>>(Prisma.sql`
      SELECT channel_id, business_id, organization_id FROM public.resolve_worker_channel(${phoneNumberId})
    `);
    if (!channel) return null;
    const context = { channelId: channel.channel_id, businessId: channel.business_id, organizationId: channel.organization_id };
    await setWorkerScope(tx, context);
    return operation(tx, context);
  }, { maxWait: 5_000, timeout: 15_000 });
}

/** Loads and validates a claimed outbound job lease and all tenant foreign-key relationships in one transaction. */
export async function withWorkerOutboundContext<T>(lease: WorkerLease, operation: (tx: DatabaseTransaction, context: WorkerTenantContext) => Promise<T>): Promise<T | null> {
  return prisma.$transaction(async (tx) => {
    const [job] = await tx.$queryRaw<Array<{ organization_id: string; business_id: string; channel_id: string; conversation_id: string; message_id: string }>>(Prisma.sql`
      SELECT organization_id, business_id, channel_id, conversation_id, message_id
      FROM public.resolve_worker_outbound_job(${lease.jobId}, ${lease.lockedAt})
    `);
    if (!job) return null;
    const context: WorkerTenantContext = {
      organizationId: job.organization_id,
      businessId: job.business_id,
      channelId: job.channel_id,
      leaseId: lease.jobId,
      leaseAt: lease.lockedAt,
    };
    await setWorkerScope(tx, context);
    return operation(tx, context);
  }, { maxWait: 5_000, timeout: 15_000 });
}
