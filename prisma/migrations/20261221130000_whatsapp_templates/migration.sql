BEGIN;

CREATE TYPE public."WhatsAppTemplateStatus" AS ENUM ('APPROVED', 'PENDING', 'REJECTED', 'PAUSED', 'DISABLED', 'MISSING');

CREATE TABLE public."WhatsAppTemplate" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "channelId" text NOT NULL,
  "wabaId" text NOT NULL,
  "metaTemplateId" text,
  "name" varchar(512) NOT NULL,
  "language" varchar(32) NOT NULL,
  "category" varchar(64) NOT NULL,
  "status" public."WhatsAppTemplateStatus" NOT NULL DEFAULT 'PENDING',
  "components" jsonb NOT NULL,
  "rejectionReason" text,
  "lastSyncedAt" timestamptz(3),
  "lastSyncError" text,
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  CONSTRAINT "WhatsAppTemplate_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WhatsAppTemplate_businessId_channelId_name_language_key" UNIQUE ("businessId", "channelId", "name", "language"),
  CONSTRAINT "WhatsAppTemplate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WhatsAppTemplate_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WhatsAppTemplate_channelId_fkey" FOREIGN KEY ("channelId") REFERENCES public."WhatsAppChannel"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "WhatsAppTemplate_org_business_status_idx"
  ON public."WhatsAppTemplate"("organizationId", "businessId", "status");
CREATE INDEX "WhatsAppTemplate_channelId_status_idx"
  ON public."WhatsAppTemplate"("channelId", "status");

GRANT SELECT, INSERT, UPDATE, DELETE ON public."WhatsAppTemplate" TO whatsapp_ai_runtime;
GRANT SELECT ON public."WhatsAppTemplate" TO whatsapp_ai_worker;
ALTER TABLE public."WhatsAppTemplate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."WhatsAppTemplate" FORCE ROW LEVEL SECURITY;

CREATE POLICY whatsapp_template_runtime_read ON public."WhatsAppTemplate"
  FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());

CREATE POLICY whatsapp_template_runtime_insert ON public."WhatsAppTemplate"
  FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND EXISTS (
      SELECT 1 FROM public."Business" b
      WHERE b."id" = "WhatsAppTemplate"."businessId"
        AND b."organizationId" = "WhatsAppTemplate"."organizationId"
    )
    AND EXISTS (
      SELECT 1 FROM public."WhatsAppChannel" c
      WHERE c."id" = "WhatsAppTemplate"."channelId"
        AND c."businessId" = "WhatsAppTemplate"."businessId"
    )
  );

CREATE POLICY whatsapp_template_runtime_update ON public."WhatsAppTemplate"
  FOR UPDATE TO whatsapp_ai_runtime
  USING (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
  )
  WITH CHECK (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND EXISTS (
      SELECT 1 FROM public."WhatsAppChannel" c
      WHERE c."id" = "WhatsAppTemplate"."channelId"
        AND c."businessId" = "WhatsAppTemplate"."businessId"
    )
  );

CREATE POLICY whatsapp_template_runtime_delete ON public."WhatsAppTemplate"
  FOR DELETE TO whatsapp_ai_runtime
  USING (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
  );

CREATE POLICY whatsapp_template_worker_read ON public."WhatsAppTemplate"
  FOR SELECT TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());

CREATE POLICY whatsapp_template_migrator_all ON public."WhatsAppTemplate"
  FOR ALL TO whatsapp_ai_migrator
  USING (true) WITH CHECK (true);

COMMIT;
