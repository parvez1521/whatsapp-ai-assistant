BEGIN;

CREATE TABLE public."WhatsAppOptIn" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "contactId" text,
  "phone" varchar(40) NOT NULL,
  "source" varchar(120) NOT NULL,
  "optedInAt" timestamptz(3) NOT NULL,
  "optedOutAt" timestamptz(3),
  "evidenceNote" text,
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  CONSTRAINT "WhatsAppOptIn_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "WhatsAppOptIn_businessId_phone_key" UNIQUE ("businessId", "phone"),
  CONSTRAINT "WhatsAppOptIn_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WhatsAppOptIn_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "WhatsAppOptIn_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES public."Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "WhatsAppOptIn_org_business_optedOut_idx"
  ON public."WhatsAppOptIn"("organizationId", "businessId", "optedOutAt");
CREATE INDEX "WhatsAppOptIn_businessId_contactId_idx"
  ON public."WhatsAppOptIn"("businessId", "contactId");

GRANT SELECT, INSERT, UPDATE, DELETE ON public."WhatsAppOptIn" TO whatsapp_ai_runtime;
GRANT SELECT, INSERT, UPDATE ON public."WhatsAppOptIn" TO whatsapp_ai_worker;
ALTER TABLE public."WhatsAppOptIn" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."WhatsAppOptIn" FORCE ROW LEVEL SECURITY;

CREATE POLICY whatsapp_opt_in_read_scope ON public."WhatsAppOptIn"
  FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
  );

CREATE POLICY whatsapp_opt_in_insert_scope ON public."WhatsAppOptIn"
  FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND EXISTS (
      SELECT 1 FROM public."Business" b
      WHERE b."id" = "WhatsAppOptIn"."businessId"
        AND b."organizationId" = "WhatsAppOptIn"."organizationId"
    )
    AND (
      "contactId" IS NULL OR EXISTS (
        SELECT 1 FROM public."Contact" c
        WHERE c."id" = "WhatsAppOptIn"."contactId"
          AND c."businessId" = "WhatsAppOptIn"."businessId"
      )
    )
  );

CREATE POLICY whatsapp_opt_in_update_scope ON public."WhatsAppOptIn"
  FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
  )
  WITH CHECK (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND EXISTS (
      SELECT 1 FROM public."Business" b
      WHERE b."id" = "WhatsAppOptIn"."businessId"
        AND b."organizationId" = "WhatsAppOptIn"."organizationId"
    )
    AND (
      "contactId" IS NULL OR EXISTS (
        SELECT 1 FROM public."Contact" c
        WHERE c."id" = "WhatsAppOptIn"."contactId"
          AND c."businessId" = "WhatsAppOptIn"."businessId"
      )
    )
  );

CREATE POLICY whatsapp_opt_in_runtime_delete ON public."WhatsAppOptIn"
  FOR DELETE TO whatsapp_ai_runtime
  USING (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
  );

CREATE POLICY whatsapp_opt_in_migrator_all ON public."WhatsAppOptIn"
  FOR ALL TO whatsapp_ai_migrator
  USING (true) WITH CHECK (true);

COMMIT;
