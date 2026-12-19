BEGIN;
REVOKE UPDATE ON public."AutomationExecution" FROM whatsapp_ai_runtime;
GRANT UPDATE ("status", "attempts", "leaseAt", "retryAfter", "completedAt", "errorCode") ON public."AutomationExecution" TO whatsapp_ai_runtime;
CREATE POLICY automation_execution_runtime_retry_update ON public."AutomationExecution" FOR UPDATE TO whatsapp_ai_runtime
  USING (
    public.app_request_context() = 'automation_retry'
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND status = 'FAILED'
  )
  WITH CHECK (
    public.app_request_context() = 'automation_retry'
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND status = 'RUNNING'
  );
COMMIT;
