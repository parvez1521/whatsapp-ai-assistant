BEGIN;

CREATE TABLE public."OnboardingProgress" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "currentStep" varchar(64) NOT NULL DEFAULT 'business_profile',
  "steps" jsonb NOT NULL,
  "completedAt" timestamptz(3),
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  CONSTRAINT "OnboardingProgress_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "OnboardingProgress_businessId_key" UNIQUE ("businessId"),
  CONSTRAINT "OnboardingProgress_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "OnboardingProgress_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "OnboardingProgress_org_business_idx"
  ON public."OnboardingProgress"("organizationId", "businessId");

GRANT SELECT, INSERT, UPDATE, DELETE ON public."OnboardingProgress" TO whatsapp_ai_runtime;
ALTER TABLE public."OnboardingProgress" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OnboardingProgress" FORCE ROW LEVEL SECURITY;

CREATE POLICY onboarding_progress_runtime_read ON public."OnboardingProgress"
  FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());

CREATE POLICY onboarding_progress_runtime_insert ON public."OnboardingProgress"
  FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND EXISTS (
      SELECT 1 FROM public."Business" b
      WHERE b."id" = "OnboardingProgress"."businessId"
        AND b."organizationId" = "OnboardingProgress"."organizationId"
    )
  );

CREATE POLICY onboarding_progress_runtime_update ON public."OnboardingProgress"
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
  );

CREATE POLICY onboarding_progress_runtime_delete ON public."OnboardingProgress"
  FOR DELETE TO whatsapp_ai_runtime
  USING (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN')
  );

CREATE POLICY onboarding_progress_migrator_all ON public."OnboardingProgress"
  FOR ALL TO whatsapp_ai_migrator
  USING (true) WITH CHECK (true);

COMMIT;
