BEGIN;

CREATE TYPE public."BroadcastCampaignStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'SENDING', 'PAUSED', 'COMPLETED', 'CANCELLED', 'FAILED');
CREATE TYPE public."BroadcastAudience" AS ENUM ('ALL_OPTED_IN', 'TAG');
CREATE TYPE public."BroadcastRecipientStatus" AS ENUM ('QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'SKIPPED', 'CANCELLED');

CREATE TABLE public."BroadcastCampaign" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "channelId" text NOT NULL,
  "templateId" text NOT NULL,
  "name" varchar(200) NOT NULL,
  "audience" public."BroadcastAudience" NOT NULL DEFAULT 'ALL_OPTED_IN',
  "tagId" text,
  "paramMapping" jsonb NOT NULL DEFAULT '[]',
  "status" public."BroadcastCampaignStatus" NOT NULL DEFAULT 'DRAFT',
  "scheduledAt" timestamptz(3),
  "startedAt" timestamptz(3),
  "pausedAt" timestamptz(3),
  "completedAt" timestamptz(3),
  "autoPausedReason" text,
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  CONSTRAINT "BroadcastCampaign_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BroadcastCampaign_businessId_id_key" UNIQUE ("businessId", "id"),
  CONSTRAINT "BroadcastCampaign_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BroadcastCampaign_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE public."BroadcastRecipient" (
  "id" text NOT NULL,
  "organizationId" text NOT NULL,
  "businessId" text NOT NULL,
  "campaignId" text NOT NULL,
  "contactId" text,
  "phone" varchar(40) NOT NULL,
  "status" public."BroadcastRecipientStatus" NOT NULL DEFAULT 'QUEUED',
  "messageId" text,
  "skipReason" varchar(120),
  "createdAt" timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz(3) NOT NULL,
  CONSTRAINT "BroadcastRecipient_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "BroadcastRecipient_campaignId_phone_key" UNIQUE ("campaignId", "phone"),
  CONSTRAINT "BroadcastRecipient_messageId_key" UNIQUE ("messageId"),
  CONSTRAINT "BroadcastRecipient_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES public."Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BroadcastRecipient_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BroadcastRecipient_campaign_fkey" FOREIGN KEY ("businessId", "campaignId") REFERENCES public."BroadcastCampaign"("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "BroadcastRecipient_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES public."Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "BroadcastCampaign_org_business_status_created_idx"
  ON public."BroadcastCampaign"("organizationId", "businessId", "status", "createdAt" DESC);
CREATE INDEX "BroadcastRecipient_business_campaign_status_idx"
  ON public."BroadcastRecipient"("businessId", "campaignId", "status");

GRANT SELECT, INSERT, UPDATE, DELETE ON public."BroadcastCampaign" TO whatsapp_ai_runtime;
GRANT SELECT, INSERT, UPDATE ON public."BroadcastCampaign" TO whatsapp_ai_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."BroadcastRecipient" TO whatsapp_ai_runtime;
GRANT SELECT, INSERT, UPDATE ON public."BroadcastRecipient" TO whatsapp_ai_worker;
ALTER TABLE public."BroadcastCampaign" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BroadcastCampaign" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."BroadcastRecipient" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BroadcastRecipient" FORCE ROW LEVEL SECURITY;

CREATE POLICY broadcast_campaign_read_scope ON public."BroadcastCampaign"
  FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY broadcast_campaign_insert_scope ON public."BroadcastCampaign"
  FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND EXISTS (SELECT 1 FROM public."Business" b WHERE b."id" = "BroadcastCampaign"."businessId" AND b."organizationId" = "BroadcastCampaign"."organizationId"));
CREATE POLICY broadcast_campaign_update_scope ON public."BroadcastCampaign"
  FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id())
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND EXISTS (SELECT 1 FROM public."Business" b WHERE b."id" = "BroadcastCampaign"."businessId" AND b."organizationId" = "BroadcastCampaign"."organizationId"));
CREATE POLICY broadcast_campaign_runtime_delete ON public."BroadcastCampaign"
  FOR DELETE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY broadcast_campaign_migrator_all ON public."BroadcastCampaign"
  FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY broadcast_recipient_read_scope ON public."BroadcastRecipient"
  FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY broadcast_recipient_insert_scope ON public."BroadcastRecipient"
  FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND EXISTS (SELECT 1 FROM public."BroadcastCampaign" c WHERE c."id" = "BroadcastRecipient"."campaignId" AND c."businessId" = "BroadcastRecipient"."businessId"));
CREATE POLICY broadcast_recipient_update_scope ON public."BroadcastRecipient"
  FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id())
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND EXISTS (SELECT 1 FROM public."BroadcastCampaign" c WHERE c."id" = "BroadcastRecipient"."campaignId" AND c."businessId" = "BroadcastRecipient"."businessId"));
CREATE POLICY broadcast_recipient_runtime_delete ON public."BroadcastRecipient"
  FOR DELETE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY broadcast_recipient_migrator_all ON public."BroadcastRecipient"
  FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

COMMIT;
