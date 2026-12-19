BEGIN;

CREATE TABLE public."BusinessScheduleRule" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "weekday" integer NOT NULL,
  "startTime" varchar(5) NOT NULL,
  "endTime" varchar(5) NOT NULL,
  "enabled" boolean NOT NULL DEFAULT true,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL,
  CONSTRAINT "BusinessScheduleRule_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BusinessScheduleRule_businessId_weekday_key" UNIQUE ("businessId", "weekday"),
  CONSTRAINT "BusinessScheduleRule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BusinessScheduleRule_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BusinessScheduleRule_weekday_check" CHECK ("weekday" >= 0 AND "weekday" <= 6),
  CONSTRAINT "BusinessScheduleRule_hours_check" CHECK (
    "startTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    AND "endTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    AND "startTime" < "endTime"
  )
);
CREATE INDEX "BusinessScheduleRule_org_business_enabled_idx" ON public."BusinessScheduleRule"("organizationId", "businessId", "enabled");

CREATE TABLE public."BusinessScheduleException" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "date" date NOT NULL,
  "isClosed" boolean NOT NULL DEFAULT true,
  "startTime" varchar(5),
  "endTime" varchar(5),
  "reason" varchar(500),
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL,
  CONSTRAINT "BusinessScheduleException_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BusinessScheduleException_businessId_date_key" UNIQUE ("businessId", "date"),
  CONSTRAINT "BusinessScheduleException_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BusinessScheduleException_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BusinessScheduleException_hours_check" CHECK (
    ("isClosed" AND "startTime" IS NULL AND "endTime" IS NULL)
    OR
    (NOT "isClosed" AND "startTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "endTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "startTime" < "endTime")
  )
);
CREATE INDEX "BusinessScheduleException_org_business_date_idx" ON public."BusinessScheduleException"("organizationId", "businessId", "date");

CREATE TABLE public."BookingSetting" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "slotDurationMinutes" integer NOT NULL DEFAULT 30,
  "bufferMinutes" integer NOT NULL DEFAULT 0,
  "minNoticeMinutes" integer NOT NULL DEFAULT 60,
  "maxAdvanceDays" integer NOT NULL DEFAULT 30,
  "capacityPerSlot" integer NOT NULL DEFAULT 1,
  "autoConfirmEnabled" boolean NOT NULL DEFAULT false,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL,
  CONSTRAINT "BookingSetting_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BookingSetting_businessId_key" UNIQUE ("businessId"),
  CONSTRAINT "BookingSetting_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BookingSetting_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BookingSetting_bounds_check" CHECK (
    "slotDurationMinutes" >= 5 AND "slotDurationMinutes" <= 480
    AND "bufferMinutes" >= 0 AND "bufferMinutes" <= 240
    AND "minNoticeMinutes" >= 0 AND "minNoticeMinutes" <= 43200
    AND "maxAdvanceDays" >= 1 AND "maxAdvanceDays" <= 365
    AND "capacityPerSlot" >= 1 AND "capacityPerSlot" <= 100
  )
);
CREATE INDEX "BookingSetting_org_business_idx" ON public."BookingSetting"("organizationId", "businessId");

GRANT SELECT, INSERT, UPDATE, DELETE ON public."BusinessScheduleRule" TO whatsapp_ai_runtime;
GRANT SELECT ON public."BusinessScheduleRule" TO whatsapp_ai_worker;
ALTER TABLE public."BusinessScheduleRule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BusinessScheduleRule" FORCE ROW LEVEL SECURITY;

CREATE POLICY business_schedule_rule_runtime_read ON public."BusinessScheduleRule" FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY business_schedule_rule_runtime_insert ON public."BusinessScheduleRule" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND EXISTS (SELECT 1 FROM public."Business" b WHERE b."id" = "BusinessScheduleRule"."businessId" AND b."organizationId" = "BusinessScheduleRule"."organizationId"));
CREATE POLICY business_schedule_rule_runtime_update ON public."BusinessScheduleRule" FOR UPDATE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'))
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY business_schedule_rule_runtime_delete ON public."BusinessScheduleRule" FOR DELETE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY business_schedule_rule_worker_read ON public."BusinessScheduleRule" FOR SELECT TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY business_schedule_rule_migrator_all ON public."BusinessScheduleRule" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public."BusinessScheduleException" TO whatsapp_ai_runtime;
GRANT SELECT ON public."BusinessScheduleException" TO whatsapp_ai_worker;
ALTER TABLE public."BusinessScheduleException" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BusinessScheduleException" FORCE ROW LEVEL SECURITY;

CREATE POLICY business_schedule_exception_runtime_read ON public."BusinessScheduleException" FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY business_schedule_exception_runtime_insert ON public."BusinessScheduleException" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND EXISTS (SELECT 1 FROM public."Business" b WHERE b."id" = "BusinessScheduleException"."businessId" AND b."organizationId" = "BusinessScheduleException"."organizationId"));
CREATE POLICY business_schedule_exception_runtime_update ON public."BusinessScheduleException" FOR UPDATE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'))
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY business_schedule_exception_runtime_delete ON public."BusinessScheduleException" FOR DELETE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY business_schedule_exception_worker_read ON public."BusinessScheduleException" FOR SELECT TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY business_schedule_exception_migrator_all ON public."BusinessScheduleException" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public."BookingSetting" TO whatsapp_ai_runtime;
GRANT SELECT ON public."BookingSetting" TO whatsapp_ai_worker;
ALTER TABLE public."BookingSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BookingSetting" FORCE ROW LEVEL SECURITY;

CREATE POLICY booking_setting_runtime_read ON public."BookingSetting" FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY booking_setting_runtime_insert ON public."BookingSetting" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND EXISTS (SELECT 1 FROM public."Business" b WHERE b."id" = "BookingSetting"."businessId" AND b."organizationId" = "BookingSetting"."organizationId"));
CREATE POLICY booking_setting_runtime_update ON public."BookingSetting" FOR UPDATE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'))
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY booking_setting_runtime_delete ON public."BookingSetting" FOR DELETE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY booking_setting_worker_read ON public."BookingSetting" FOR SELECT TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY booking_setting_migrator_all ON public."BookingSetting" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

COMMIT;
