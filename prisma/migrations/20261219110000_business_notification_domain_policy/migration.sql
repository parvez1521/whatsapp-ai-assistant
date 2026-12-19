BEGIN;
-- Workflow-node alerts identify their execution and node. Domain notices are
-- emitted atomically with a successful operation and carry no node id. Restrict
-- admin-only notice recipients to OWNER/ADMIN; assignment notices may target
-- the assigned agent but still require organization membership.
DROP POLICY business_notification_worker_insert ON public."BusinessNotification";
CREATE POLICY business_notification_worker_insert ON public."BusinessNotification" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND EXISTS (
      SELECT 1 FROM public."OrganizationMember" member
      WHERE member."organizationId" = public.app_context_organization_id()
        AND member."userId" = "BusinessNotification"."recipientUserId"
        AND (
          "BusinessNotification"."type" = 'CONVERSATION_ASSIGNED'
          OR "BusinessNotification"."type" = 'WORKFLOW_ALERT'
          OR member."role" IN ('OWNER', 'ADMIN')
        )
    )
    AND (
      ("automationExecutionId" IS NOT NULL AND "automationNodeId" IS NOT NULL AND "type" = 'WORKFLOW_ALERT')
      OR ("automationNodeId" IS NULL AND "type" IN (
        'NEW_LEAD', 'NEW_BOOKING_REQUEST', 'HUMAN_SUPPORT_REQUESTED',
        'CONVERSATION_ASSIGNED', 'WORKFLOW_FAILED', 'APPOINTMENT_PENDING_CONFIRMATION'
      ))
    )
  );
COMMIT;
