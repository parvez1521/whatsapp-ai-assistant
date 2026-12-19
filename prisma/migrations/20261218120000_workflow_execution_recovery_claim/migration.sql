BEGIN;
GRANT SELECT ON public."AutomationExecution" TO whatsapp_ai_worker_owner;
GRANT UPDATE ("status", "attempts", "leaseAt", "retryAfter", "completedAt", "errorCode") ON public."AutomationExecution" TO whatsapp_ai_worker_owner;
GRANT SELECT ON public."Conversation", public."WhatsAppChannel", public."Message" TO whatsapp_ai_worker_owner;
CREATE POLICY automation_execution_resolver_select ON public."AutomationExecution" FOR SELECT TO whatsapp_ai_worker_owner USING (true);
CREATE POLICY automation_execution_resolver_update ON public."AutomationExecution" FOR UPDATE TO whatsapp_ai_worker_owner USING (true) WITH CHECK (true);
CREATE POLICY conversation_recovery_resolver_select ON public."Conversation" FOR SELECT TO whatsapp_ai_worker_owner USING (true);
CREATE POLICY channel_recovery_resolver_select ON public."WhatsAppChannel" FOR SELECT TO whatsapp_ai_worker_owner USING (true);
CREATE POLICY message_recovery_resolver_select ON public."Message" FOR SELECT TO whatsapp_ai_worker_owner USING (true);

CREATE OR REPLACE FUNCTION public.claim_expired_workflow_executions(p_lease_ms integer, p_max_attempts integer, p_limit integer)
RETURNS TABLE(execution_id text, workflow_id text, phone_number_id text, conversation_id text, external_message_id text, attempt integer, dead_letter boolean)
LANGUAGE sql VOLATILE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  WITH selected AS (
    SELECT e.id, e.attempts, e."workflowId", e."conversationId", e."triggerEventId", ch."phoneNumberId"
    FROM public."AutomationExecution" e
    JOIN public."Conversation" c ON c.id = e."conversationId" AND c."businessId" = e."businessId"
    JOIN public."WhatsAppChannel" ch ON ch.id = c."whatsappChannelId" AND ch."businessId" = c."businessId"
    JOIN public."Message" m ON m."businessId" = e."businessId" AND m."conversationId" = c.id AND m."channelMessageId" = e."triggerEventId" AND m.direction = 'INBOUND'
    WHERE (e.status = 'RUNNING' AND e."leaseAt" < NOW() - (GREATEST(1000, LEAST(p_lease_ms, 3600000)) * INTERVAL '1 millisecond'))
       OR (e.status = 'FAILED' AND e."retryAfter" IS NOT NULL AND e."retryAfter" <= NOW())
    ORDER BY COALESCE(e."retryAfter", e."leaseAt") ASC, e."startedAt" ASC
    FOR UPDATE OF e SKIP LOCKED
    LIMIT GREATEST(1, LEAST(p_limit, 100))
  ), updated AS (
    UPDATE public."AutomationExecution" e
    SET status = CASE WHEN selected.attempts >= p_max_attempts THEN 'DEAD_LETTER'::public."AutomationExecutionStatus" ELSE 'RUNNING'::public."AutomationExecutionStatus" END,
        attempts = CASE WHEN selected.attempts >= p_max_attempts THEN selected.attempts ELSE selected.attempts + 1 END,
        "leaseAt" = CASE WHEN selected.attempts >= p_max_attempts THEN NULL ELSE NOW() END, "retryAfter" = NULL,
        "completedAt" = CASE WHEN selected.attempts >= p_max_attempts THEN NOW() ELSE NULL END,
        "errorCode" = CASE WHEN selected.attempts >= p_max_attempts THEN 'automation_execution_attempts_exhausted' ELSE NULL END
    FROM selected
    WHERE e.id = selected.id
    RETURNING e.id, e."workflowId", e."conversationId", e."triggerEventId", e.attempts, e.status
  )
  SELECT updated.id, updated."workflowId", ch."phoneNumberId", updated."conversationId", updated."triggerEventId", updated.attempts,
    updated.status = 'DEAD_LETTER'::public."AutomationExecutionStatus"
  FROM updated
  JOIN public."Conversation" c ON c.id = updated."conversationId"
  JOIN public."WhatsAppChannel" ch ON ch.id = c."whatsappChannelId"
$$;
ALTER FUNCTION public.claim_expired_workflow_executions(integer, integer, integer) OWNER TO whatsapp_ai_worker_owner;
REVOKE ALL ON FUNCTION public.claim_expired_workflow_executions(integer, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_expired_workflow_executions(integer, integer, integer) TO whatsapp_ai_worker;
COMMIT;
