BEGIN;

CREATE TABLE public."BetaInviteCode" (
  "id" text NOT NULL,
  "code" varchar(64) NOT NULL,
  "maxUses" integer NOT NULL DEFAULT 1,
  "usedCount" integer NOT NULL DEFAULT 0,
  "expiresAt" timestamptz(3),
  "revokedAt" timestamptz(3),
  "createdByUserId" text,
  "note" varchar(300),
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  CONSTRAINT "BetaInviteCode_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BetaInviteCode_code_key" UNIQUE ("code"),
  CONSTRAINT "BetaInviteCode_uses_check" CHECK ("maxUses" >= 1 AND "usedCount" >= 0 AND "usedCount" <= "maxUses")
);

GRANT SELECT, INSERT, UPDATE ON public."BetaInviteCode" TO whatsapp_ai_runtime;
ALTER TABLE public."BetaInviteCode" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BetaInviteCode" FORCE ROW LEVEL SECURITY;

CREATE POLICY beta_invite_runtime_read ON public."BetaInviteCode"
  FOR SELECT TO whatsapp_ai_runtime
  USING ("revokedAt" IS NULL);

CREATE POLICY beta_invite_runtime_update ON public."BetaInviteCode"
  FOR UPDATE TO whatsapp_ai_runtime
  USING ("revokedAt" IS NULL AND "usedCount" < "maxUses")
  WITH CHECK ("usedCount" <= "maxUses");

CREATE POLICY beta_invite_migrator_all ON public."BetaInviteCode"
  FOR ALL TO whatsapp_ai_migrator
  USING (true) WITH CHECK (true);

CREATE TABLE public."TenantUsageCounter" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "periodKey" varchar(16) NOT NULL,
  "messagesCount" integer NOT NULL DEFAULT 0,
  "aiRepliesCount" integer NOT NULL DEFAULT 0,
  "automationsCount" integer NOT NULL DEFAULT 0,
  "limitNotifiedAt" timestamptz(3),
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  CONSTRAINT "TenantUsageCounter_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TenantUsageCounter_businessId_periodKey_key" UNIQUE ("businessId", "periodKey"),
  CONSTRAINT "TenantUsageCounter_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TenantUsageCounter_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "TenantUsageCounter_org_business_period_idx"
  ON public."TenantUsageCounter"("organizationId", "businessId", "periodKey");

GRANT SELECT, INSERT, UPDATE ON public."TenantUsageCounter" TO whatsapp_ai_runtime, whatsapp_ai_worker;
ALTER TABLE public."TenantUsageCounter" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."TenantUsageCounter" FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_usage_read_scope ON public."TenantUsageCounter"
  FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());

CREATE POLICY tenant_usage_insert_scope ON public."TenantUsageCounter"
  FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND EXISTS (
      SELECT 1 FROM public."Business" b
      WHERE b."id" = "TenantUsageCounter"."businessId"
        AND b."organizationId" = "TenantUsageCounter"."organizationId"
    )
  );

CREATE POLICY tenant_usage_update_scope ON public."TenantUsageCounter"
  FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id())
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());

CREATE POLICY tenant_usage_migrator_all ON public."TenantUsageCounter"
  FOR ALL TO whatsapp_ai_migrator
  USING (true) WITH CHECK (true);

COMMIT;
