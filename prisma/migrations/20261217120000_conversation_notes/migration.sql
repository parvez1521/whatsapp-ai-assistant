BEGIN;

CREATE TYPE public."ConversationNoteSource" AS ENUM ('USER', 'AUTOMATION');
CREATE UNIQUE INDEX "Conversation_businessId_id_key" ON public."Conversation"("businessId", "id");

CREATE TABLE public."ConversationNote" (
  "id" text NOT NULL,
  "businessId" text NOT NULL,
  "conversationId" text NOT NULL,
  "authorUserId" text,
  "source" public."ConversationNoteSource" NOT NULL DEFAULT 'USER',
  "content" varchar(2000) NOT NULL,
  "idempotencyKey" text NOT NULL,
  "automationExecutionId" text,
  "automationNodeId" text,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ConversationNote_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ConversationNote_idempotencyKey_key" UNIQUE ("idempotencyKey"),
  CONSTRAINT "ConversationNote_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ConversationNote_businessId_conversationId_fkey" FOREIGN KEY ("businessId", "conversationId") REFERENCES public."Conversation"("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ConversationNote_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES public."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "ConversationNote_businessId_conversationId_createdAt_idx" ON public."ConversationNote"("businessId", "conversationId", "createdAt" DESC);

GRANT SELECT, INSERT ON public."ConversationNote" TO whatsapp_ai_runtime, whatsapp_ai_worker;
ALTER TABLE public."ConversationNote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."ConversationNote" FORCE ROW LEVEL SECURITY;

CREATE POLICY conversation_note_runtime_read ON public."ConversationNote" FOR SELECT TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id());
CREATE POLICY conversation_note_runtime_insert ON public."ConversationNote" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("businessId" = public.app_context_business_id() AND "source" = 'USER'
    AND "authorUserId" = public.app_context_user_id());
CREATE POLICY conversation_note_worker_read ON public."ConversationNote" FOR SELECT TO whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id());
CREATE POLICY conversation_note_worker_insert ON public."ConversationNote" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK ("businessId" = public.app_context_business_id() AND "source" = 'AUTOMATION'
    AND "authorUserId" IS NULL AND "automationExecutionId" IS NOT NULL AND "automationNodeId" IS NOT NULL);
CREATE POLICY conversation_note_migrator_access ON public."ConversationNote" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

COMMIT;
