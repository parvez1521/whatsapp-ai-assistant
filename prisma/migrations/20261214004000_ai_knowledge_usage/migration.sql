-- CreateEnum
CREATE TYPE "KnowledgeSourceType" AS ENUM ('TEXT', 'BUSINESS_INFO', 'SERVICE', 'PRODUCT', 'PRICING', 'POLICY', 'HOURS', 'PDF', 'MARKDOWN', 'TXT');

-- CreateEnum
CREATE TYPE "KnowledgeDocumentStatus" AS ENUM ('PROCESSING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "AIResponseLanguage" AS ENUM ('AUTO', 'ENGLISH', 'HINDI', 'HINGLISH');

-- CreateEnum
CREATE TYPE "AIResponseStyle" AS ENUM ('PROFESSIONAL', 'FRIENDLY', 'CASUAL', 'FORMAL', 'CONCISE');

-- CreateEnum
CREATE TYPE "AIUsageSource" AS ENUM ('WHATSAPP', 'PLAYGROUND');

-- CreateEnum
CREATE TYPE "AIUsageStatus" AS ENUM ('SUCCESS', 'ERROR', 'LIMIT_REACHED');

-- AlterTable
ALTER TABLE "BotSetting" ADD COLUMN     "businessDescription" TEXT,
ADD COLUMN     "customInstructions" TEXT,
ADD COLUMN     "fallbackMessage" TEXT,
ADD COLUMN     "greetingMessage" TEXT,
ADD COLUMN     "maxResponseLength" INTEGER NOT NULL DEFAULT 400,
ADD COLUMN     "responseLanguage" "AIResponseLanguage" NOT NULL DEFAULT 'AUTO',
ADD COLUMN     "responseStyle" "AIResponseStyle" NOT NULL DEFAULT 'FRIENDLY';

-- CreateTable
CREATE TABLE "KnowledgeDocument" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT,
    "sourceType" "KnowledgeSourceType" NOT NULL,
    "sourceName" TEXT,
    "status" "KnowledgeDocumentStatus" NOT NULL DEFAULT 'PROCESSING',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "content" TEXT NOT NULL,
    "processingError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KnowledgeDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KnowledgeChunk" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KnowledgeChunk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIUsageCounter" (
    "dateKey" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "requestCount" INTEGER NOT NULL DEFAULT 0,
    "successCount" INTEGER NOT NULL DEFAULT 0,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "responseTimeMsTotal" BIGINT NOT NULL DEFAULT 0,
    "promptTokensTotal" BIGINT NOT NULL DEFAULT 0,
    "completionTokensTotal" BIGINT NOT NULL DEFAULT 0,
    "providerQuotaExhausted" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIUsageCounter_pkey" PRIMARY KEY ("dateKey","scopeKey")
);

-- CreateTable
CREATE TABLE "AIUsageRecord" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "source" "AIUsageSource" NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT,
    "status" "AIUsageStatus" NOT NULL,
    "errorCode" TEXT,
    "responseTimeMs" INTEGER NOT NULL DEFAULT 0,
    "promptTokens" INTEGER,
    "completionTokens" INTEGER,
    "reportedNeurons" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIUsageRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KnowledgeDocument_businessId_status_enabled_idx" ON "KnowledgeDocument"("businessId", "status", "enabled");

-- CreateIndex
CREATE INDEX "KnowledgeDocument_businessId_category_idx" ON "KnowledgeDocument"("businessId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeDocument_businessId_id_key" ON "KnowledgeDocument"("businessId", "id");

-- CreateIndex
CREATE INDEX "KnowledgeChunk_businessId_documentId_idx" ON "KnowledgeChunk"("businessId", "documentId");

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeChunk_documentId_chunkIndex_key" ON "KnowledgeChunk"("documentId", "chunkIndex");

-- CreateIndex
CREATE INDEX "AIUsageCounter_dateKey_requestCount_idx" ON "AIUsageCounter"("dateKey", "requestCount");

-- CreateIndex
CREATE INDEX "AIUsageRecord_organizationId_createdAt_idx" ON "AIUsageRecord"("organizationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AIUsageRecord_businessId_createdAt_idx" ON "AIUsageRecord"("businessId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AIUsageRecord_source_status_createdAt_idx" ON "AIUsageRecord"("source", "status", "createdAt" DESC);

-- AddForeignKey
ALTER TABLE "KnowledgeDocument" ADD CONSTRAINT "KnowledgeDocument_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeChunk" ADD CONSTRAINT "KnowledgeChunk_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KnowledgeChunk" ADD CONSTRAINT "KnowledgeChunk_businessId_documentId_fkey" FOREIGN KEY ("businessId", "documentId") REFERENCES "KnowledgeDocument"("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIUsageRecord" ADD CONSTRAINT "AIUsageRecord_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIUsageRecord" ADD CONSTRAINT "AIUsageRecord_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Tenant-scoped PostgreSQL full-text search indexes used by the retrieval service.
CREATE INDEX "KnowledgeChunk_content_fts_idx" ON "KnowledgeChunk" USING GIN (to_tsvector('simple', "content"));
CREATE INDEX "FAQ_question_answer_fts_idx" ON "FAQ" USING GIN (to_tsvector('simple', "question" || ' ' || "answer"));
