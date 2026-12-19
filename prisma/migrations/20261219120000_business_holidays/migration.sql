BEGIN;
CREATE TABLE public."BusinessHoliday" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "date" date NOT NULL,
  "name" varchar(120) NOT NULL,
  "description" varchar(500),
  "isClosedAllDay" boolean NOT NULL DEFAULT true,
  "openTime" varchar(5),
  "closeTime" varchar(5),
  "recursAnnually" boolean NOT NULL DEFAULT false,
  "isActive" boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL,
  CONSTRAINT "BusinessHoliday_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BusinessHoliday_businessId_date_key" UNIQUE ("businessId", "date"),
  CONSTRAINT "BusinessHoliday_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BusinessHoliday_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BusinessHoliday_hours_check" CHECK (
    ("isClosedAllDay" AND "openTime" IS NULL AND "closeTime" IS NULL)
    OR
    (NOT "isClosedAllDay" AND "openTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "closeTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
  )
);
CREATE INDEX "BusinessHoliday_org_business_active_date_idx" ON public."BusinessHoliday"("organizationId", "businessId", "isActive", "date");
GRANT SELECT, INSERT, UPDATE, DELETE ON public."BusinessHoliday" TO whatsapp_ai_runtime;
GRANT SELECT ON public."BusinessHoliday" TO whatsapp_ai_worker;
ALTER TABLE public."BusinessHoliday" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BusinessHoliday" FORCE ROW LEVEL SECURITY;
CREATE POLICY business_holiday_runtime_read ON public."BusinessHoliday" FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY business_holiday_runtime_insert ON public."BusinessHoliday" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND EXISTS (SELECT 1 FROM public."Business" b WHERE b."id" = "BusinessHoliday"."businessId" AND b."organizationId" = "BusinessHoliday"."organizationId"));
CREATE POLICY business_holiday_runtime_update ON public."BusinessHoliday" FOR UPDATE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'))
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY business_holiday_runtime_delete ON public."BusinessHoliday" FOR DELETE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY business_holiday_worker_read ON public."BusinessHoliday" FOR SELECT TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY business_holiday_migrator_all ON public."BusinessHoliday" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
COMMIT;
