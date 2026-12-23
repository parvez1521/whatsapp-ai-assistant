BEGIN;

CREATE TABLE public."AiProviderSetting" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "provider" varchar(40) NOT NULL,
  "model" varchar(160) NOT NULL,
  "encryptedApiKey" text,
  "encryptionIv" text,
  "encryptionAuthTag" text,
  "encryptionKeyVersion" integer,
  "enabled" boolean NOT NULL DEFAULT true,
  "priority" integer NOT NULL DEFAULT 100,
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  CONSTRAINT "AiProviderSetting_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AiProviderSetting_organizationId_provider_model_key" UNIQUE ("organizationId", "provider", "model"),
  CONSTRAINT "AiProviderSetting_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AiProviderSetting_organizationId_enabled_priority_idx"
  ON public."AiProviderSetting"("organizationId", "enabled", "priority");

GRANT SELECT, INSERT, UPDATE, DELETE ON public."AiProviderSetting" TO whatsapp_ai_runtime;
GRANT SELECT ON public."AiProviderSetting" TO whatsapp_ai_worker;
ALTER TABLE public."AiProviderSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."AiProviderSetting" FORCE ROW LEVEL SECURITY;

CREATE POLICY ai_provider_setting_read_scope ON public."AiProviderSetting"
  FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id());
CREATE POLICY ai_provider_setting_insert_scope ON public."AiProviderSetting"
  FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("organizationId" = public.app_context_organization_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY ai_provider_setting_update_scope ON public."AiProviderSetting"
  FOR UPDATE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id())
  WITH CHECK ("organizationId" = public.app_context_organization_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY ai_provider_setting_runtime_delete ON public."AiProviderSetting"
  FOR DELETE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY ai_provider_setting_migrator_all ON public."AiProviderSetting"
  FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

COMMIT;
