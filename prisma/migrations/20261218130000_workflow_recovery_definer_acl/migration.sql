BEGIN;
SET LOCAL ROLE whatsapp_ai_worker_owner;
REVOKE EXECUTE ON FUNCTION public.claim_expired_workflow_executions(integer, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_expired_workflow_executions(integer, integer, integer) TO whatsapp_ai_worker;
COMMIT;
