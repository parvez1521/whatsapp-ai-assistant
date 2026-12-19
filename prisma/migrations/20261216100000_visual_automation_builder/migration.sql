-- CreateEnum
CREATE TYPE "AutomationWorkflowStatus" AS ENUM ('DRAFT', 'ACTIVE', 'DISABLED');

-- CreateEnum
CREATE TYPE "AutomationExecutionStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "AutomationStepStatus" AS ENUM ('RUNNING', 'SUCCEEDED', 'FAILED', 'SKIPPED');

-- CreateTable
CREATE TABLE "AutomationWorkflow" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "AutomationWorkflowStatus" NOT NULL DEFAULT 'DRAFT',
    "priority" INTEGER NOT NULL DEFAULT 100,
    "draftDefinition" JSONB NOT NULL,
    "activeVersion" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AutomationWorkflow_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationWorkflowVersion" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "definition" JSONB NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AutomationWorkflowVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationExecution" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "workflowVersionId" TEXT NOT NULL,
    "conversationId" TEXT,
    "triggerEventId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "AutomationExecutionStatus" NOT NULL DEFAULT 'RUNNING',
    "currentNodeId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "errorCode" TEXT,

    CONSTRAINT "AutomationExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AutomationExecutionStep" (
    "id" TEXT NOT NULL,
    "executionId" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "status" "AutomationStepStatus" NOT NULL DEFAULT 'RUNNING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "resultSummary" JSONB,
    "errorCode" TEXT,

    CONSTRAINT "AutomationExecutionStep_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AutomationWorkflow_organizationId_businessId_status_priorit_idx" ON "AutomationWorkflow"("organizationId", "businessId", "status", "priority");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationWorkflow_id_businessId_key" ON "AutomationWorkflow"("id", "businessId");

-- CreateIndex
CREATE INDEX "AutomationWorkflowVersion_workflowId_publishedAt_idx" ON "AutomationWorkflowVersion"("workflowId", "publishedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "AutomationWorkflowVersion_workflowId_version_key" ON "AutomationWorkflowVersion"("workflowId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationWorkflowVersion_workflowId_id_key" ON "AutomationWorkflowVersion"("workflowId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationExecution_idempotencyKey_key" ON "AutomationExecution"("idempotencyKey");

-- CreateIndex
CREATE INDEX "AutomationExecution_organizationId_businessId_startedAt_idx" ON "AutomationExecution"("organizationId", "businessId", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "AutomationExecution_workflowId_status_startedAt_idx" ON "AutomationExecution"("workflowId", "status", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "AutomationExecution_conversationId_startedAt_idx" ON "AutomationExecution"("conversationId", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "AutomationExecution_triggerEventId_idx" ON "AutomationExecution"("triggerEventId");

-- CreateIndex
CREATE INDEX "AutomationExecutionStep_executionId_startedAt_idx" ON "AutomationExecutionStep"("executionId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "AutomationExecutionStep_executionId_nodeId_key" ON "AutomationExecutionStep"("executionId", "nodeId");

-- AddForeignKey
ALTER TABLE "AutomationWorkflow" ADD CONSTRAINT "AutomationWorkflow_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationWorkflow" ADD CONSTRAINT "AutomationWorkflow_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationWorkflow" ADD CONSTRAINT "AutomationWorkflow_id_activeVersion_fkey" FOREIGN KEY ("id", "activeVersion") REFERENCES "AutomationWorkflowVersion"("workflowId", "version") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationWorkflowVersion" ADD CONSTRAINT "AutomationWorkflowVersion_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "AutomationWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecution" ADD CONSTRAINT "AutomationExecution_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecution" ADD CONSTRAINT "AutomationExecution_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecution" ADD CONSTRAINT "AutomationExecution_workflowId_businessId_fkey" FOREIGN KEY ("workflowId", "businessId") REFERENCES "AutomationWorkflow"("id", "businessId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecution" ADD CONSTRAINT "AutomationExecution_workflowId_workflowVersionId_fkey" FOREIGN KEY ("workflowId", "workflowVersionId") REFERENCES "AutomationWorkflowVersion"("workflowId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AutomationExecutionStep" ADD CONSTRAINT "AutomationExecutionStep_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "AutomationExecution"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Tenant workflow authoring: OWNER/ADMIN only. Worker can read published versions for its derived business context.
CREATE POLICY automation_workflow_runtime_read ON public."AutomationWorkflow" FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY automation_workflow_runtime_insert ON public."AutomationWorkflow" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND EXISTS (SELECT 1 FROM public."Business" b WHERE b.id = "AutomationWorkflow"."businessId" AND b."organizationId" = "AutomationWorkflow"."organizationId"));
CREATE POLICY automation_workflow_runtime_update ON public."AutomationWorkflow" FOR UPDATE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'))
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND EXISTS (SELECT 1 FROM public."Business" b WHERE b.id = "AutomationWorkflow"."businessId" AND b."organizationId" = "AutomationWorkflow"."organizationId"));
CREATE POLICY automation_workflow_runtime_delete ON public."AutomationWorkflow" FOR DELETE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY automation_workflow_worker_read ON public."AutomationWorkflow" FOR SELECT TO whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND status = 'ACTIVE' AND "activeVersion" IS NOT NULL);
CREATE POLICY automation_workflow_migrator_all ON public."AutomationWorkflow" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY automation_version_runtime_read ON public."AutomationWorkflowVersion" FOR SELECT TO whatsapp_ai_runtime
  USING (EXISTS (SELECT 1 FROM public."AutomationWorkflow" w WHERE w.id = "AutomationWorkflowVersion"."workflowId"
    AND w."organizationId" = public.app_context_organization_id() AND w."businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')));
CREATE POLICY automation_version_runtime_insert ON public."AutomationWorkflowVersion" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK (EXISTS (SELECT 1 FROM public."AutomationWorkflow" w WHERE w.id = "AutomationWorkflowVersion"."workflowId"
    AND w."organizationId" = public.app_context_organization_id() AND w."businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')));
CREATE POLICY automation_version_worker_read ON public."AutomationWorkflowVersion" FOR SELECT TO whatsapp_ai_worker
  USING (EXISTS (SELECT 1 FROM public."AutomationWorkflow" w WHERE w.id = "AutomationWorkflowVersion"."workflowId"
    AND w."businessId" = public.app_context_business_id() AND w.status = 'ACTIVE' AND w."activeVersion" = "AutomationWorkflowVersion".version));
CREATE POLICY automation_version_migrator_all ON public."AutomationWorkflowVersion" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY automation_execution_runtime_read ON public."AutomationExecution" FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY automation_execution_worker_read ON public."AutomationExecution" FOR SELECT TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY automation_execution_worker_insert ON public."AutomationExecution" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND EXISTS (SELECT 1 FROM public."AutomationWorkflow" w WHERE w.id = "AutomationExecution"."workflowId"
      AND w."businessId" = "AutomationExecution"."businessId" AND w.status = 'ACTIVE'
      AND w."activeVersion" IS NOT NULL));
CREATE POLICY automation_execution_worker_update ON public."AutomationExecution" FOR UPDATE TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id())
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY automation_execution_migrator_all ON public."AutomationExecution" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY automation_step_runtime_read ON public."AutomationExecutionStep" FOR SELECT TO whatsapp_ai_runtime
  USING (EXISTS (SELECT 1 FROM public."AutomationExecution" e WHERE e.id = "AutomationExecutionStep"."executionId"
    AND e."organizationId" = public.app_context_organization_id() AND e."businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')));
CREATE POLICY automation_step_worker_read ON public."AutomationExecutionStep" FOR SELECT TO whatsapp_ai_worker
  USING (EXISTS (SELECT 1 FROM public."AutomationExecution" e WHERE e.id = "AutomationExecutionStep"."executionId"
    AND e."businessId" = public.app_context_business_id()));
CREATE POLICY automation_step_worker_insert ON public."AutomationExecutionStep" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK (EXISTS (SELECT 1 FROM public."AutomationExecution" e WHERE e.id = "AutomationExecutionStep"."executionId"
    AND e."businessId" = public.app_context_business_id()));
CREATE POLICY automation_step_worker_update ON public."AutomationExecutionStep" FOR UPDATE TO whatsapp_ai_worker
  USING (EXISTS (SELECT 1 FROM public."AutomationExecution" e WHERE e.id = "AutomationExecutionStep"."executionId"
    AND e."businessId" = public.app_context_business_id()))
  WITH CHECK (EXISTS (SELECT 1 FROM public."AutomationExecution" e WHERE e.id = "AutomationExecutionStep"."executionId"
    AND e."businessId" = public.app_context_business_id()));
CREATE POLICY automation_step_migrator_all ON public."AutomationExecutionStep" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

ALTER TABLE public."AutomationWorkflow" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."AutomationWorkflow" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."AutomationWorkflowVersion" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."AutomationWorkflowVersion" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."AutomationExecution" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."AutomationExecution" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."AutomationExecutionStep" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."AutomationExecutionStep" FORCE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON public."AutomationWorkflow", public."AutomationWorkflowVersion",
  public."AutomationExecution", public."AutomationExecutionStep" TO whatsapp_ai_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."AutomationWorkflow", public."AutomationWorkflowVersion",
  public."AutomationExecution", public."AutomationExecutionStep" TO whatsapp_ai_runtime;
