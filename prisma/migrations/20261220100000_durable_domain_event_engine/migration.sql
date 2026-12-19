ALTER TYPE public."AutomationExecutionStatus" ADD VALUE IF NOT EXISTS 'LOOP_DETECTED';
ALTER TYPE public."WorkflowRecoveryEventType" ADD VALUE IF NOT EXISTS 'LOOP_DETECTED';
CREATE TYPE public."DomainEventType" AS ENUM (
  'CONTACT_CREATED', 'LEAD_CREATED', 'BOOKING_REQUEST_CREATED', 'HUMAN_ASSISTANCE_REQUESTED',
  'CONVERSATION_ASSIGNED', 'CONTACT_TAG_ADDED', 'CONTACT_TAG_REMOVED', 'CONVERSATION_STATUS_CHANGED'
);
CREATE TYPE public."DomainEventSourceKind" AS ENUM ('EXTERNAL', 'HUMAN', 'SYSTEM', 'WORKFLOW');
CREATE TYPE public."DomainEventStatus" AS ENUM ('PENDING', 'PROCESSING', 'PROCESSED', 'FAILED', 'LOOP_DETECTED');

ALTER TABLE public."Conversation" ADD COLUMN "statusRevision" integer NOT NULL DEFAULT 0;
ALTER TABLE public."AutomationExecution"
  ADD COLUMN "domainEventId" text,
  ADD COLUMN "eventType" public."DomainEventType",
  ADD COLUMN "sourceType" text,
  ADD COLUMN "sourceId" text,
  ADD COLUMN "correlationId" text,
  ADD COLUMN "causationId" text,
  ADD COLUMN "originWorkflowId" text,
  ADD COLUMN "originExecutionId" text,
  ADD COLUMN "workflowDepth" integer NOT NULL DEFAULT 0;

CREATE TABLE public."DomainEvent" (
  "id" text NOT NULL,
  "eventId" text NOT NULL,
  "idempotencyKey" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "eventType" public."DomainEventType" NOT NULL,
  "sourceType" varchar(64) NOT NULL,
  "sourceId" varchar(128) NOT NULL,
  "conversationId" text,
  "payload" jsonb NOT NULL,
  "sourceKind" public."DomainEventSourceKind" NOT NULL,
  "correlationId" text NOT NULL,
  "causationId" text,
  "originWorkflowId" text,
  "originExecutionId" text,
  "workflowDepth" integer NOT NULL DEFAULT 0,
  "workflowPath" text[] NOT NULL DEFAULT ARRAY[]::text[],
  "transitionCount" integer NOT NULL DEFAULT 0,
  "status" public."DomainEventStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" integer NOT NULL DEFAULT 0,
  "availableAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lockedAt" timestamptz,
  "processedAt" timestamptz,
  "lastErrorCode" text,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL,
  CONSTRAINT "DomainEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DomainEvent_eventId_key" UNIQUE ("eventId"),
  CONSTRAINT "DomainEvent_idempotencyKey_key" UNIQUE ("idempotencyKey"),
  CONSTRAINT "DomainEvent_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "DomainEvent_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "DomainEvent_depth_check" CHECK ("workflowDepth" BETWEEN 0 AND 32 AND "transitionCount" BETWEEN 0 AND 64),
  CONSTRAINT "DomainEvent_attempts_check" CHECK ("attempts" >= 0)
);
CREATE INDEX "DomainEvent_status_availableAt_createdAt_idx" ON public."DomainEvent"("status", "availableAt", "createdAt");
CREATE INDEX "DomainEvent_organizationId_businessId_eventType_createdAt_idx" ON public."DomainEvent"("organizationId", "businessId", "eventType", "createdAt" DESC);
CREATE INDEX "DomainEvent_correlationId_workflowDepth_idx" ON public."DomainEvent"("correlationId", "workflowDepth");
CREATE INDEX "AutomationExecution_correlationId_workflowId_startedAt_idx" ON public."AutomationExecution"("correlationId", "workflowId", "startedAt");
ALTER TABLE public."AutomationExecution" ADD CONSTRAINT "AutomationExecution_domainEventId_fkey" FOREIGN KEY ("domainEventId") REFERENCES public."DomainEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

GRANT SELECT, INSERT ON public."DomainEvent" TO whatsapp_ai_runtime;
GRANT SELECT, INSERT, UPDATE ON public."DomainEvent" TO whatsapp_ai_worker;
REVOKE DELETE ON public."DomainEvent" FROM whatsapp_ai_runtime, whatsapp_ai_worker;
ALTER TABLE public."DomainEvent" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."DomainEvent" FORCE ROW LEVEL SECURITY;
CREATE POLICY domain_event_runtime_select ON public."DomainEvent" FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY domain_event_runtime_insert ON public."DomainEvent" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY domain_event_worker_select ON public."DomainEvent" FOR SELECT TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY domain_event_worker_insert ON public."DomainEvent" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY domain_event_worker_update ON public."DomainEvent" FOR UPDATE TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id())
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY domain_event_worker_owner_select ON public."DomainEvent" FOR SELECT TO whatsapp_ai_worker_owner USING (true);
CREATE POLICY domain_event_worker_owner_update ON public."DomainEvent" FOR UPDATE TO whatsapp_ai_worker_owner USING (true) WITH CHECK (true);
CREATE POLICY domain_event_migrator_all ON public."DomainEvent" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
GRANT SELECT ON public."DomainEvent" TO whatsapp_ai_worker_owner;
GRANT UPDATE ("status", "attempts", "availableAt", "lockedAt", "lastErrorCode") ON public."DomainEvent" TO whatsapp_ai_worker_owner;

CREATE OR REPLACE FUNCTION public.claim_domain_events(p_limit integer)
RETURNS TABLE(event_id text, locked_at timestamptz, organization_id text, business_id text)
LANGUAGE sql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  WITH exhausted AS (
    UPDATE public."DomainEvent"
    SET status = 'FAILED'::public."DomainEventStatus", "lockedAt" = NULL, "lastErrorCode" = 'domain_event_attempts_exhausted', "updatedAt" = NOW()
    WHERE status = 'PROCESSING'::public."DomainEventStatus" AND "lockedAt" < NOW() - INTERVAL '60 seconds' AND attempts >= 5
    RETURNING id
  ), selected AS (
    SELECT id
    FROM public."DomainEvent"
    WHERE attempts < 5 AND (
      (status IN ('PENDING'::public."DomainEventStatus", 'FAILED'::public."DomainEventStatus") AND "availableAt" <= NOW())
      OR (status = 'PROCESSING'::public."DomainEventStatus" AND "lockedAt" < NOW() - INTERVAL '60 seconds')
    )
    ORDER BY "availableAt" ASC, "createdAt" ASC, id ASC
    FOR UPDATE SKIP LOCKED
    LIMIT GREATEST(1, LEAST(p_limit, 50))
  ), claimed AS (
    UPDATE public."DomainEvent" AS event
    SET status = 'PROCESSING'::public."DomainEventStatus", attempts = event.attempts + 1, "lockedAt" = NOW(), "updatedAt" = NOW()
    FROM selected
    WHERE event.id = selected.id
    RETURNING event."eventId", event."lockedAt", event."organizationId", event."businessId"
  )
  SELECT "eventId", "lockedAt", "organizationId", "businessId" FROM claimed
$$;
ALTER FUNCTION public.claim_domain_events(integer) OWNER TO whatsapp_ai_worker_owner;
SET LOCAL ROLE whatsapp_ai_worker_owner;
REVOKE ALL ON FUNCTION public.claim_domain_events(integer) FROM PUBLIC, whatsapp_ai_runtime, whatsapp_ai_ingress;
GRANT EXECUTE ON FUNCTION public.claim_domain_events(integer) TO whatsapp_ai_worker;
RESET ROLE;
