BEGIN;

CREATE TABLE public."Contact" (
  "id" text NOT NULL,
  "businessId" text NOT NULL,
  "phone" text NOT NULL,
  "name" text,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Contact_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "Contact_businessId_id_key" UNIQUE ("businessId", "id"),
  CONSTRAINT "Contact_businessId_phone_key" UNIQUE ("businessId", "phone"),
  CONSTRAINT "Contact_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Contact_businessId_name_idx" ON public."Contact"("businessId", "name");

-- Preserve existing conversation identities when the normalized CRM identity table is introduced.
INSERT INTO public."Contact" ("id", "businessId", "phone", "name", "createdAt", "updatedAt")
SELECT 'ct_' || md5(c."businessId" || ':' || c."customerPhone"), c."businessId", c."customerPhone",
       max(c."customerName"), min(c."createdAt"), max(c."updatedAt")
FROM public."Conversation" c
GROUP BY c."businessId", c."customerPhone"
ON CONFLICT ("businessId", "phone") DO NOTHING;

ALTER TABLE public."Conversation" ADD COLUMN "contactId" text;
UPDATE public."Conversation" c
SET "contactId" = ct."id"
FROM public."Contact" ct
WHERE ct."businessId" = c."businessId" AND ct."phone" = c."customerPhone";
ALTER TABLE public."Conversation"
  ADD CONSTRAINT "Conversation_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES public."Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Conversation_businessId_contactId_idx" ON public."Conversation"("businessId", "contactId");

CREATE TABLE public."ContactTag" (
  "id" text NOT NULL,
  "businessId" text NOT NULL,
  "name" text NOT NULL,
  "color" text NOT NULL DEFAULT '#0f766e',
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContactTag_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ContactTag_businessId_id_key" UNIQUE ("businessId", "id"),
  CONSTRAINT "ContactTag_businessId_name_key" UNIQUE ("businessId", "name"),
  CONSTRAINT "ContactTag_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ContactTag_color_check" CHECK ("color" ~ '^#[0-9A-Fa-f]{6}$')
);
CREATE INDEX "ContactTag_businessId_createdAt_idx" ON public."ContactTag"("businessId", "createdAt");

CREATE TABLE public."ContactTagAssignment" (
  "id" text NOT NULL,
  "businessId" text NOT NULL,
  "contactId" text NOT NULL,
  "tagId" text NOT NULL,
  "createdAt" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ContactTagAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ContactTagAssignment_businessId_contactId_tagId_key" UNIQUE ("businessId", "contactId", "tagId"),
  CONSTRAINT "ContactTagAssignment_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES public."Business"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ContactTagAssignment_businessId_contactId_fkey" FOREIGN KEY ("businessId", "contactId") REFERENCES public."Contact"("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ContactTagAssignment_businessId_tagId_fkey" FOREIGN KEY ("businessId", "tagId") REFERENCES public."ContactTag"("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ContactTagAssignment_businessId_tagId_contactId_idx" ON public."ContactTagAssignment"("businessId", "tagId", "contactId");

GRANT SELECT, INSERT, UPDATE ON public."Contact" TO whatsapp_ai_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."Contact" TO whatsapp_ai_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."ContactTag" TO whatsapp_ai_runtime, whatsapp_ai_worker;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."ContactTagAssignment" TO whatsapp_ai_runtime, whatsapp_ai_worker;

ALTER TABLE public."Contact" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Contact" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."ContactTag" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."ContactTag" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."ContactTagAssignment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."ContactTagAssignment" FORCE ROW LEVEL SECURITY;

CREATE POLICY contact_tenant_read ON public."Contact" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id());
CREATE POLICY contact_runtime_write ON public."Contact" FOR ALL TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id()) WITH CHECK ("businessId" = public.app_context_business_id());
CREATE POLICY contact_worker_write ON public."Contact" FOR ALL TO whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id()) WITH CHECK ("businessId" = public.app_context_business_id());
CREATE POLICY contact_migrator_access ON public."Contact" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY contact_tag_tenant_read ON public."ContactTag" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id());
CREATE POLICY contact_tag_runtime_write ON public."ContactTag" FOR ALL TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'))
  WITH CHECK ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY contact_tag_worker_read ON public."ContactTag" FOR SELECT TO whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id());
CREATE POLICY contact_tag_migrator_access ON public."ContactTag" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY contact_tag_assignment_tenant_read ON public."ContactTagAssignment" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id());
CREATE POLICY contact_tag_assignment_runtime_write ON public."ContactTagAssignment" FOR ALL TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id()) WITH CHECK ("businessId" = public.app_context_business_id());
CREATE POLICY contact_tag_assignment_worker_write ON public."ContactTagAssignment" FOR ALL TO whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id()) WITH CHECK ("businessId" = public.app_context_business_id());
CREATE POLICY contact_tag_assignment_migrator_access ON public."ContactTagAssignment" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

COMMIT;
