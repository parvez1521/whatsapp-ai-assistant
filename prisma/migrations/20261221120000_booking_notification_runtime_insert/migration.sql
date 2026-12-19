BEGIN;

GRANT INSERT ON public."BusinessNotification" TO whatsapp_ai_runtime;

CREATE POLICY business_notification_runtime_insert ON public."BusinessNotification"
  FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND EXISTS (
      SELECT 1 FROM public."OrganizationMember" member
      WHERE member."organizationId" = public.app_context_organization_id()
        AND member."userId" = "BusinessNotification"."recipientUserId"
        AND member."role" IN ('OWNER', 'ADMIN')
    )
    AND "automationNodeId" IS NULL
    AND "type" IN ('NEW_BOOKING_REQUEST', 'APPOINTMENT_PENDING_CONFIRMATION')
  );

COMMIT;
