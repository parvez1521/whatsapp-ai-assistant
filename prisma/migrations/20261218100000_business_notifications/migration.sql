BEGIN;

CREATE TYPE public."NotificationType" AS ENUM (
  'NEW_LEAD', 'NEW_BOOKING_REQUEST', 'HUMAN_SUPPORT_REQUESTED',
  'CONVERSATION_ASSIGNED', 'WORKFLOW_FAILED', 'APPOINTMENT_PENDING_CONFIRMATION', 'WORKFLOW_ALERT'
);
CREATE TABLE public."BusinessNotification" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "recipientUserId" text NOT NULL,
  "conversationId" text,
  "type" public."NotificationType" NOT NULL,
  "title" varchar(160) NOT NULL,
  "body" varchar(500) NOT NULL,
  "href" varchar(400) NOT NULL,
  "idempotencyKey" text NOT NULL,
  "automationExecutionId" text,
  "automationNodeId" text,
  "readAt" timestamptz,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessNotification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BusinessNotification_idempotencyKey_key" UNIQUE ("idempotencyKey"),
  CONSTRAINT "BusinessNotification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BusinessNotification_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BusinessNotification_recipientUserId_fkey" FOREIGN KEY ("recipientUserId") REFERENCES public."User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BusinessNotification_businessId_conversationId_fkey" FOREIGN KEY ("businessId", "conversationId") REFERENCES public."Conversation"("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "BusinessNotification_org_recipient_read_created_idx" ON public."BusinessNotification"("organizationId", "recipientUserId", "readAt", "createdAt" DESC);
CREATE INDEX "BusinessNotification_business_conversation_created_idx" ON public."BusinessNotification"("businessId", "conversationId", "createdAt" DESC);

GRANT SELECT, UPDATE ("readAt") ON public."BusinessNotification" TO whatsapp_ai_runtime;
GRANT SELECT, INSERT ON public."BusinessNotification" TO whatsapp_ai_worker;
ALTER TABLE public."BusinessNotification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BusinessNotification" FORCE ROW LEVEL SECURITY;
CREATE POLICY business_notification_runtime_read ON public."BusinessNotification" FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND "recipientUserId" = public.app_context_user_id());
CREATE POLICY business_notification_runtime_update ON public."BusinessNotification" FOR UPDATE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND "recipientUserId" = public.app_context_user_id())
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND "recipientUserId" = public.app_context_user_id());
CREATE POLICY business_notification_worker_read ON public."BusinessNotification" FOR SELECT TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY business_notification_worker_insert ON public."BusinessNotification" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK (
    "organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND "automationExecutionId" IS NOT NULL AND "automationNodeId" IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public."OrganizationMember" member
      WHERE member."organizationId" = public.app_context_organization_id()
        AND member."userId" = "BusinessNotification"."recipientUserId"
    )
  );
CREATE POLICY business_notification_migrator_access ON public."BusinessNotification" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

COMMIT;
