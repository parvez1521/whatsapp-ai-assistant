SET LOCAL ROLE whatsapp_ai_worker_owner;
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
    SET status = 'PROCESSING'::public."DomainEventStatus", attempts = event.attempts + 1,
      "lockedAt" = date_trunc('milliseconds', NOW()), "updatedAt" = date_trunc('milliseconds', NOW())
    FROM selected
    WHERE event.id = selected.id
    RETURNING event."eventId", event."lockedAt", event."organizationId", event."businessId"
  )
  SELECT "eventId", "lockedAt", "organizationId", "businessId" FROM claimed
$$;
REVOKE ALL ON FUNCTION public.claim_domain_events(integer) FROM PUBLIC, whatsapp_ai_runtime, whatsapp_ai_ingress;
GRANT EXECUTE ON FUNCTION public.claim_domain_events(integer) TO whatsapp_ai_worker;
RESET ROLE;
