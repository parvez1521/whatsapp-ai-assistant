CREATE TYPE "WhatsAppProvider" AS ENUM ('META_CLOUD_API');
CREATE TYPE "WhatsAppConnectionStatus" AS ENUM ('PENDING_CREDENTIALS', 'CONNECTED', 'ERROR', 'DISCONNECTED');
CREATE TYPE "WebhookEventStatus" AS ENUM ('PROCESSING', 'PROCESSED', 'IGNORED', 'FAILED');
ALTER TYPE "MessageDeliveryStatus" ADD VALUE 'DELIVERED';
ALTER TYPE "MessageDeliveryStatus" ADD VALUE 'READ';

CREATE TABLE "WhatsAppChannel" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "provider" "WhatsAppProvider" NOT NULL DEFAULT 'META_CLOUD_API',
  "displayName" TEXT,
  "phoneNumberId" TEXT NOT NULL,
  "whatsappBusinessAccountId" TEXT,
  "displayPhoneNumber" TEXT,
  "verifiedName" TEXT,
  "encryptedAccessToken" TEXT,
  "encryptionIv" TEXT,
  "encryptionAuthTag" TEXT,
  "encryptionKeyVersion" INTEGER,
  "connectionStatus" "WhatsAppConnectionStatus" NOT NULL DEFAULT 'PENDING_CREDENTIALS',
  "lastVerifiedAt" TIMESTAMP(3),
  "lastErrorCode" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WhatsAppChannel_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WhatsAppChannel_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Preserve legacy IDs and display data, but never copy the global token into tenant storage.
INSERT INTO "WhatsAppChannel" (
  "id", "businessId", "phoneNumberId", "whatsappBusinessAccountId", "displayPhoneNumber",
  "connectionStatus", "createdAt", "updatedAt"
)
SELECT
  'channel_' || b."id", b."id", b."whatsappPhoneNumberId", b."whatsappBusinessAccountId", b."whatsappDisplayPhone",
  'PENDING_CREDENTIALS', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "Business" b
WHERE b."whatsappPhoneNumberId" IS NOT NULL AND b."whatsappPhoneNumberId" <> '';

ALTER TABLE "Conversation" ADD COLUMN "whatsappChannelId" TEXT;
ALTER TABLE "Message" ADD COLUMN "whatsappChannelId" TEXT;
ALTER TABLE "Message" ADD COLUMN "clientRequestId" TEXT;
ALTER TABLE "Message" ADD COLUMN "providerTimestamp" TIMESTAMP(3);

UPDATE "Conversation" c
SET "whatsappChannelId" = 'channel_' || c."businessId"
WHERE EXISTS (SELECT 1 FROM "WhatsAppChannel" w WHERE w."id" = 'channel_' || c."businessId");

UPDATE "Message" m
SET "whatsappChannelId" = c."whatsappChannelId"
FROM "Conversation" c
WHERE m."conversationId" = c."id" AND c."whatsappChannelId" IS NOT NULL;

ALTER TABLE "Business" DROP CONSTRAINT IF EXISTS "Business_whatsappPhoneNumberId_fkey";
DROP INDEX IF EXISTS "Business_whatsappPhoneNumberId_key";
ALTER TABLE "Business" DROP COLUMN "whatsappPhoneNumberId";
ALTER TABLE "Business" DROP COLUMN "whatsappBusinessAccountId";
ALTER TABLE "Business" DROP COLUMN "whatsappDisplayPhone";

CREATE TABLE "WebhookEvent" (
  "id" TEXT NOT NULL,
  "provider" "WhatsAppProvider" NOT NULL DEFAULT 'META_CLOUD_API',
  "fingerprint" TEXT NOT NULL,
  "eventObject" TEXT NOT NULL,
  "messageCount" INTEGER NOT NULL DEFAULT 0,
  "statusCount" INTEGER NOT NULL DEFAULT 0,
  "status" "WebhookEventStatus" NOT NULL DEFAULT 'PROCESSING',
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMP(3),
  "lastErrorCode" TEXT,
  CONSTRAINT "WebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WhatsAppChannel_phoneNumberId_key" ON "WhatsAppChannel"("phoneNumberId");
CREATE INDEX "WhatsAppChannel_businessId_connectionStatus_idx" ON "WhatsAppChannel"("businessId", "connectionStatus");
CREATE INDEX "WhatsAppChannel_whatsappBusinessAccountId_idx" ON "WhatsAppChannel"("whatsappBusinessAccountId");
CREATE UNIQUE INDEX "WebhookEvent_fingerprint_key" ON "WebhookEvent"("fingerprint");
CREATE INDEX "WebhookEvent_status_receivedAt_idx" ON "WebhookEvent"("status", "receivedAt");
CREATE INDEX "WebhookEvent_receivedAt_idx" ON "WebhookEvent"("receivedAt" DESC);
CREATE UNIQUE INDEX "Message_clientRequestId_key" ON "Message"("clientRequestId");
CREATE INDEX "Conversation_whatsappChannelId_lastMessageAt_idx" ON "Conversation"("whatsappChannelId", "lastMessageAt" DESC);
CREATE INDEX "Message_whatsappChannelId_createdAt_idx" ON "Message"("whatsappChannelId", "createdAt" DESC);
DROP INDEX "Conversation_businessId_customerPhone_key";
CREATE UNIQUE INDEX "Conversation_businessId_whatsappChannelId_customerPhone_key" ON "Conversation"("businessId", "whatsappChannelId", "customerPhone");

ALTER TABLE "Conversation"
  ADD CONSTRAINT "Conversation_whatsappChannelId_fkey"
  FOREIGN KEY ("whatsappChannelId") REFERENCES "WhatsAppChannel"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Message"
  ADD CONSTRAINT "Message_whatsappChannelId_fkey"
  FOREIGN KEY ("whatsappChannelId") REFERENCES "WhatsAppChannel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

