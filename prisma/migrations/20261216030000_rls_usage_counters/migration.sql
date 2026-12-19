BEGIN;
CREATE POLICY ai_counter_scope_select ON public."AIUsageCounter" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING (public.app_context_organization_id() IS NOT NULL AND
    ("scopeKey" = 'global' OR "scopeKey" = 'org:' || public.app_context_organization_id()));
CREATE POLICY ai_counter_scope_insert ON public."AIUsageCounter" FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK (public.app_context_organization_id() IS NOT NULL AND
    ("scopeKey" = 'global' OR "scopeKey" = 'org:' || public.app_context_organization_id()));
CREATE POLICY ai_counter_scope_update ON public."AIUsageCounter" FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING (public.app_context_organization_id() IS NOT NULL AND
    ("scopeKey" = 'global' OR "scopeKey" = 'org:' || public.app_context_organization_id()))
  WITH CHECK (public.app_context_organization_id() IS NOT NULL AND
    ("scopeKey" = 'global' OR "scopeKey" = 'org:' || public.app_context_organization_id()));
CREATE POLICY ai_counter_migration_access ON public."AIUsageCounter" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
ALTER TABLE public."AIUsageCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."AIUsageCounter" FORCE ROW LEVEL SECURITY;
COMMIT;
