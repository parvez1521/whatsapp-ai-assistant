-- Enum additions commit separately because PostgreSQL cannot use newly added values in the same transaction.
CREATE TYPE "OutboundMessageJobStatus" AS ENUM ('QUEUED', 'PROCESSING', 'SENT', 'FAILED', 'AMBIGUOUS', 'DEAD_LETTER', 'CANCELLED');
CREATE TYPE "WorkerProcessStatus" AS ENUM ('RUNNING', 'STOPPING', 'FAILED');
ALTER TYPE "MessageDeliveryStatus" ADD VALUE 'AMBIGUOUS';
ALTER TYPE "MessageDeliveryStatus" ADD VALUE 'CANCELLED';
ALTER TYPE "WebhookEventStatus" ADD VALUE 'PENDING';
ALTER TYPE "WebhookEventStatus" ADD VALUE 'DEAD_LETTER';
