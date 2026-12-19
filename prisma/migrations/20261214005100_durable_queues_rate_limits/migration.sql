-- DropIndex
DROP INDEX "WebhookEvent_status_receivedAt_idx";

-- AlterTable
ALTER TABLE "WebhookEvent" ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "channelId" TEXT,
ADD COLUMN     "duplicateCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "eventType" TEXT NOT NULL DEFAULT 'META_WEBHOOK',
ADD COLUMN     "lockedAt" TIMESTAMP(3),
ADD COLUMN     "organizationId" TEXT,
ADD COLUMN     "payloadAuthTag" TEXT,
ADD COLUMN     "payloadCiphertext" TEXT,
ADD COLUMN     "payloadIv" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3),
ALTER COLUMN "status" SET DEFAULT 'PENDING';

-- Backfill existing rows without inventing payloads that were never retained.
UPDATE "WebhookEvent" SET "updatedAt" = "receivedAt" WHERE "updatedAt" IS NULL;
ALTER TABLE "WebhookEvent" ALTER COLUMN "updatedAt" SET NOT NULL;

-- CreateTable
CREATE TABLE "WorkerHeartbeat" (
    "workerId" TEXT NOT NULL,
    "status" "WorkerProcessStatus" NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSuccessAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkerHeartbeat_pkey" PRIMARY KEY ("workerId")
);

-- CreateTable
CREATE TABLE "OutboundMessageJob" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "OutboundMessageJobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMP(3),
    "sendStartedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "lastErrorCode" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutboundMessageJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitCounter" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "resetAt" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitCounter_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "WorkerHeartbeat_status_lastSeenAt_idx" ON "WorkerHeartbeat"("status", "lastSeenAt");

-- CreateIndex
CREATE UNIQUE INDEX "OutboundMessageJob_messageId_key" ON "OutboundMessageJob"("messageId");

-- CreateIndex
CREATE UNIQUE INDEX "OutboundMessageJob_idempotencyKey_key" ON "OutboundMessageJob"("idempotencyKey");

-- CreateIndex
CREATE INDEX "OutboundMessageJob_status_availableAt_createdAt_idx" ON "OutboundMessageJob"("status", "availableAt", "createdAt");

-- CreateIndex
CREATE INDEX "OutboundMessageJob_organizationId_createdAt_idx" ON "OutboundMessageJob"("organizationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "OutboundMessageJob_businessId_status_createdAt_idx" ON "OutboundMessageJob"("businessId", "status", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "RateLimitCounter_resetAt_idx" ON "RateLimitCounter"("resetAt");

-- CreateIndex
CREATE INDEX "WebhookEvent_status_availableAt_receivedAt_idx" ON "WebhookEvent"("status", "availableAt", "receivedAt");

-- CreateIndex
CREATE INDEX "WebhookEvent_lockedAt_idx" ON "WebhookEvent"("lockedAt");

-- AddForeignKey
ALTER TABLE "OutboundMessageJob" ADD CONSTRAINT "OutboundMessageJob_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutboundMessageJob" ADD CONSTRAINT "OutboundMessageJob_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutboundMessageJob" ADD CONSTRAINT "OutboundMessageJob_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES "WhatsAppChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutboundMessageJob" ADD CONSTRAINT "OutboundMessageJob_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutboundMessageJob" ADD CONSTRAINT "OutboundMessageJob_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Keep counters and retry state within valid bounds.
ALTER TABLE "WebhookEvent" ADD CONSTRAINT "WebhookEvent_attempts_nonnegative_check" CHECK ("attempts" >= 0);
ALTER TABLE "WebhookEvent" ADD CONSTRAINT "WebhookEvent_duplicateCount_nonnegative_check" CHECK ("duplicateCount" >= 0);
ALTER TABLE "OutboundMessageJob" ADD CONSTRAINT "OutboundMessageJob_attempts_nonnegative_check" CHECK ("attempts" >= 0);
ALTER TABLE "RateLimitCounter" ADD CONSTRAINT "RateLimitCounter_count_nonnegative_check" CHECK ("count" >= 0);
