BEGIN;

-- The migrator has explicit NOINHERIT membership and enters each NOLOGIN owner
-- role only for the function ACL it owns. This avoids broad role inheritance.
SET LOCAL ROLE whatsapp_ai_auth_owner;
REVOKE ALL ON FUNCTION public.lookup_user_for_auth(text), public.lookup_user_id_by_email(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lookup_user_for_auth(text), public.lookup_user_id_by_email(text) TO whatsapp_ai_runtime;
RESET ROLE;

SET LOCAL ROLE whatsapp_ai_worker_owner;
REVOKE ALL ON FUNCTION public.resolve_worker_channel(text), public.resolve_worker_outbound_job(text, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.resolve_worker_channel(text), public.resolve_worker_outbound_job(text, timestamptz) TO whatsapp_ai_worker;
RESET ROLE;

SET LOCAL ROLE whatsapp_ai_ingress_owner;
REVOKE ALL ON FUNCTION public.ingest_meta_webhook(text, text, text, text[], integer, integer, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ingest_meta_webhook(text, text, text, text[], integer, integer, text, text, text) TO whatsapp_ai_ingress;
RESET ROLE;

COMMIT;
