BEGIN;
ALTER TYPE public."AutomationExecutionStatus" ADD VALUE 'DEAD_LETTER';
CREATE TYPE public."WorkflowRecoveryEventType" AS ENUM ('AUTOMATIC_RETRY_CLAIMED', 'RECOVERED', 'RETRY_FAILED', 'DEAD_LETTERED', 'MANUAL_RETRY');
ALTER TABLE public."AutomationExecution" ADD COLUMN "leaseAt" timestamptz DEFAULT CURRENT_TIMESTAMP, ADD COLUMN "retryAfter" timestamptz;
CREATE INDEX "AutomationExecution_status_lease_idx" ON public."AutomationExecution"("status", "leaseAt");
CREATE INDEX "AutomationExecution_status_retryAfter_idx" ON public."AutomationExecution"("status", "retryAfter");
CREATE TABLE public."WorkflowRecoveryEvent" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "executionId" text NOT NULL,
  "actorUserId" text,
  "type" public."WorkflowRecoveryEventType" NOT NULL,
  "attempt" integer NOT NULL,
  "errorCode" text,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "WorkflowRecoveryEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WorkflowRecoveryEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkflowRecoveryEvent_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkflowRecoveryEvent_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES public."AutomationExecution"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WorkflowRecoveryEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES public."User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "WorkflowRecoveryEvent_org_business_execution_created_idx" ON public."WorkflowRecoveryEvent"("organizationId", "businessId", "executionId", "createdAt");
GRANT SELECT, INSERT ON public."WorkflowRecoveryEvent" TO whatsapp_ai_worker;
GRANT SELECT, INSERT ON public."WorkflowRecoveryEvent" TO whatsapp_ai_runtime;
ALTER TABLE public."WorkflowRecoveryEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."WorkflowRecoveryEvent" FORCE ROW LEVEL SECURITY;
CREATE POLICY workflow_recovery_runtime_read ON public."WorkflowRecoveryEvent" FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY workflow_recovery_runtime_manual_insert ON public."WorkflowRecoveryEvent" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN') AND "type" = 'MANUAL_RETRY' AND "actorUserId" = public.app_context_user_id());
CREATE POLICY workflow_recovery_worker_read ON public."WorkflowRecoveryEvent" FOR SELECT TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY workflow_recovery_worker_insert ON public."WorkflowRecoveryEvent" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND "actorUserId" IS NULL AND "type" <> 'MANUAL_RETRY');
CREATE POLICY workflow_recovery_migrator_all ON public."WorkflowRecoveryEvent" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
COMMIT;
