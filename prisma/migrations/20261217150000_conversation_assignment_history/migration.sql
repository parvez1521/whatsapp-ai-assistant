BEGIN;

CREATE TYPE public."ConversationAssignmentSource" AS ENUM ('USER', 'AUTOMATION');
CREATE TABLE public."ConversationAssignment" (
  "id" text NOT NULL,
  "businessId" text NOT NULL,
  "conversationId" text NOT NULL,
  "assignedToUserId" text,
  "assignedByUserId" text,
  "source" public."ConversationAssignmentSource" NOT NULL,
  "idempotencyKey" text NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ConversationAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ConversationAssignment_idempotencyKey_key" UNIQUE ("idempotencyKey"),
  CONSTRAINT "ConversationAssignment_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ConversationAssignment_businessId_conversationId_fkey" FOREIGN KEY ("businessId", "conversationId") REFERENCES public."Conversation"("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ConversationAssignment_assignedToUserId_fkey" FOREIGN KEY ("assignedToUserId") REFERENCES public."User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "ConversationAssignment_assignedByUserId_fkey" FOREIGN KEY ("assignedByUserId") REFERENCES public."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "ConversationAssignment_businessId_conversationId_createdAt_idx" ON public."ConversationAssignment"("businessId", "conversationId", "createdAt" DESC);
CREATE INDEX "ConversationAssignment_businessId_assignedToUserId_createdAt_idx" ON public."ConversationAssignment"("businessId", "assignedToUserId", "createdAt" DESC);

GRANT SELECT, INSERT ON public."ConversationAssignment" TO whatsapp_ai_runtime, whatsapp_ai_worker;
ALTER TABLE public."ConversationAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."ConversationAssignment" FORCE ROW LEVEL SECURITY;
CREATE POLICY conversation_assignment_runtime_read ON public."ConversationAssignment" FOR SELECT TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id());
CREATE POLICY conversation_assignment_worker_read ON public."ConversationAssignment" FOR SELECT TO whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id());
CREATE POLICY conversation_assignment_runtime_insert ON public."ConversationAssignment" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("businessId" = public.app_context_business_id() AND "source" = 'USER' AND "assignedByUserId" = public.app_context_user_id());
CREATE POLICY conversation_assignment_worker_insert ON public."ConversationAssignment" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK ("businessId" = public.app_context_business_id() AND "source" = 'AUTOMATION' AND "assignedByUserId" IS NULL);
CREATE POLICY conversation_assignment_migrator_access ON public."ConversationAssignment" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

COMMIT;
