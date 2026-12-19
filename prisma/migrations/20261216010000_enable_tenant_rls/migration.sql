BEGIN;

-- Context readers are SECURITY INVOKER. Missing/empty transaction-local settings return NULL.
CREATE OR REPLACE FUNCTION public.app_context_user_id() RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, public
AS $$ SELECT NULLIF(current_setting('app.current_user_id', true), '') $$;
CREATE OR REPLACE FUNCTION public.app_context_organization_id() RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, public
AS $$ SELECT NULLIF(current_setting('app.current_organization_id', true), '') $$;
CREATE OR REPLACE FUNCTION public.app_context_business_id() RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, public
AS $$ SELECT NULLIF(current_setting('app.current_business_id', true), '') $$;
CREATE OR REPLACE FUNCTION public.app_context_channel_id() RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, public
AS $$ SELECT NULLIF(current_setting('app.current_channel_id', true), '') $$;
CREATE OR REPLACE FUNCTION public.app_context_role() RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, public
AS $$ SELECT NULLIF(current_setting('app.current_role', true), '') $$;
CREATE OR REPLACE FUNCTION public.app_request_context() RETURNS text
LANGUAGE sql STABLE SET search_path = pg_catalog, public
AS $$ SELECT COALESCE(NULLIF(current_setting('app.request_context', true), ''), 'tenant') $$;

REVOKE ALL ON FUNCTION public.app_context_user_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.app_context_organization_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.app_context_business_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.app_context_channel_id() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.app_context_role() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.app_request_context() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.app_context_user_id(), public.app_context_organization_id(),
  public.app_context_business_id(), public.app_context_channel_id(), public.app_context_role(),
  public.app_request_context() TO whatsapp_ai_runtime, whatsapp_ai_worker,
  whatsapp_ai_auth_owner, whatsapp_ai_worker_owner, whatsapp_ai_ingress_owner;

-- Narrow identity lookup functions. Login gets the password hash by exact email; member invite gets only the ID.
CREATE OR REPLACE FUNCTION public.lookup_user_for_auth(p_email text)
RETURNS TABLE(id text, email text, name text, password_hash text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT u.id, u.email, u.name, u."passwordHash"
  FROM public."User" AS u
  WHERE u.email = lower(p_email)
  LIMIT 1
$$;
CREATE OR REPLACE FUNCTION public.lookup_user_id_by_email(p_email text)
RETURNS TABLE(id text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$ SELECT u.id FROM public."User" AS u WHERE u.email = lower(p_email) LIMIT 1 $$;
ALTER FUNCTION public.lookup_user_for_auth(text) OWNER TO whatsapp_ai_auth_owner;
ALTER FUNCTION public.lookup_user_id_by_email(text) OWNER TO whatsapp_ai_auth_owner;
GRANT SELECT ON public."User" TO whatsapp_ai_auth_owner;

-- Worker discovery is performed by fixed, read-only SECURITY DEFINER queries. Return only tenant identifiers.
CREATE OR REPLACE FUNCTION public.resolve_worker_channel(p_phone_number_id text)
RETURNS TABLE(channel_id text, business_id text, organization_id text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT c.id, b.id, b."organizationId"
  FROM public."WhatsAppChannel" AS c
  JOIN public."Business" AS b ON b.id = c."businessId"
  WHERE c."phoneNumberId" = p_phone_number_id
  LIMIT 1
$$;
CREATE OR REPLACE FUNCTION public.resolve_worker_outbound_job(p_job_id text, p_locked_at timestamptz)
RETURNS TABLE(organization_id text, business_id text, channel_id text, conversation_id text, message_id text)
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT j."organizationId", j."businessId", j."channelId", j."conversationId", j."messageId"
  FROM public."OutboundMessageJob" AS j
  JOIN public."Business" AS b ON b.id = j."businessId" AND b."organizationId" = j."organizationId"
  JOIN public."WhatsAppChannel" AS ch ON ch.id = j."channelId" AND ch."businessId" = j."businessId"
  JOIN public."Conversation" AS c ON c.id = j."conversationId" AND c."businessId" = j."businessId" AND c."whatsappChannelId" = j."channelId"
  JOIN public."Message" AS m ON m.id = j."messageId" AND m."businessId" = j."businessId" AND m."conversationId" = j."conversationId" AND m."whatsappChannelId" = j."channelId"
  WHERE j.id = p_job_id AND j.status = 'PROCESSING' AND j."lockedAt" = p_locked_at
  LIMIT 1
$$;
ALTER FUNCTION public.resolve_worker_channel(text) OWNER TO whatsapp_ai_worker_owner;
ALTER FUNCTION public.resolve_worker_outbound_job(text, timestamptz) OWNER TO whatsapp_ai_worker_owner;
GRANT SELECT ON public."Business", public."WhatsAppChannel", public."OutboundMessageJob", public."Conversation", public."Message" TO whatsapp_ai_worker_owner;

-- The webhook ingress function owner has no login and only the columns/tables needed by its fixed operation.
ALTER FUNCTION public.ingest_meta_webhook(text, text, text, text[], integer, integer, text, text, text) OWNER TO whatsapp_ai_ingress_owner;
GRANT SELECT ON public."Business", public."WhatsAppChannel" TO whatsapp_ai_ingress_owner;
GRANT SELECT, INSERT, UPDATE ON public."WebhookEvent" TO whatsapp_ai_ingress_owner;

-- User-owned identity rows.
CREATE POLICY user_read_self ON public."User" FOR SELECT TO whatsapp_ai_runtime
  USING (id = public.app_context_user_id() OR (
    public.app_context_role() IN ('OWNER', 'ADMIN') AND EXISTS (
      SELECT 1 FROM public."OrganizationMember" AS m
      WHERE m."userId" = id AND m."organizationId" = public.app_context_organization_id()
    )
  ));
CREATE POLICY user_signup_insert ON public."User" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK (public.app_request_context() = 'signup' AND id = public.app_context_user_id());
CREATE POLICY user_auth_owner_select ON public."User" FOR SELECT TO whatsapp_ai_auth_owner USING (true);
CREATE POLICY user_migration_access ON public."User" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

-- Organization and membership bootstrap/discovery. Membership reads are self-scoped until tenant context is set.
CREATE POLICY organization_read_member ON public."Organization" FOR SELECT TO whatsapp_ai_runtime
  USING (id = public.app_context_organization_id() AND EXISTS (
    SELECT 1 FROM public."OrganizationMember" AS m
    WHERE m."organizationId" = id AND m."userId" = public.app_context_user_id()
  ));
CREATE POLICY organization_signup_insert ON public."Organization" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK (public.app_request_context() = 'signup' AND id = public.app_context_organization_id());
CREATE POLICY organization_owner_update ON public."Organization" FOR UPDATE TO whatsapp_ai_runtime
  USING (id = public.app_context_organization_id() AND public.app_context_role() = 'OWNER')
  WITH CHECK (id = public.app_context_organization_id() AND public.app_context_role() = 'OWNER');
CREATE POLICY organization_migration_access ON public."Organization" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY member_read_self_or_admin ON public."OrganizationMember" FOR SELECT TO whatsapp_ai_runtime
  USING ("userId" = public.app_context_user_id() OR (
    "organizationId" = public.app_context_organization_id() AND public.app_context_role() IN ('OWNER', 'ADMIN')
  ));
CREATE POLICY member_signup_insert ON public."OrganizationMember" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK (public.app_request_context() = 'signup' AND "organizationId" = public.app_context_organization_id()
    AND "userId" = public.app_context_user_id() AND role = 'OWNER');
CREATE POLICY member_admin_insert ON public."OrganizationMember" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "userId" <> public.app_context_user_id()
    AND role <> 'OWNER' AND (
      public.app_context_role() = 'OWNER' OR (public.app_context_role() = 'ADMIN' AND role = 'AGENT')
    ));
CREATE POLICY member_admin_update ON public."OrganizationMember" FOR UPDATE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "userId" <> public.app_context_user_id()
    AND role <> 'OWNER' AND (public.app_context_role() = 'OWNER' OR (public.app_context_role() = 'ADMIN' AND role = 'AGENT')))
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "userId" <> public.app_context_user_id()
    AND role <> 'OWNER' AND (public.app_context_role() = 'OWNER' OR (public.app_context_role() = 'ADMIN' AND role = 'AGENT')));
CREATE POLICY member_admin_delete ON public."OrganizationMember" FOR DELETE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "userId" <> public.app_context_user_id()
    AND role <> 'OWNER' AND (public.app_context_role() = 'OWNER' OR (public.app_context_role() = 'ADMIN' AND role = 'AGENT')));
CREATE POLICY member_migration_access ON public."OrganizationMember" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

-- Business settings and business-owned reference data.
CREATE POLICY business_read_scope ON public."Business" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING (("organizationId" = public.app_context_organization_id() AND (
      id = public.app_context_business_id() OR public.app_context_business_id() IS NULL OR public.app_request_context() = 'signup'
    )) OR (current_user = 'whatsapp_ai_worker' AND id = public.app_context_business_id()));
CREATE POLICY business_signup_insert ON public."Business" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK (public.app_request_context() = 'signup' AND id = public.app_context_business_id()
    AND "organizationId" = public.app_context_organization_id());
CREATE POLICY business_admin_update ON public."Business" FOR UPDATE TO whatsapp_ai_runtime
  USING (id = public.app_context_business_id() AND "organizationId" = public.app_context_organization_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'))
  WITH CHECK (id = public.app_context_business_id() AND "organizationId" = public.app_context_organization_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY business_migration_access ON public."Business" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
CREATE POLICY business_worker_resolver_select ON public."Business" FOR SELECT TO whatsapp_ai_worker_owner USING (true);
CREATE POLICY business_ingress_resolver_select ON public."Business" FOR SELECT TO whatsapp_ai_ingress_owner USING (true);

CREATE POLICY bot_setting_read_scope ON public."BotSetting" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id());
CREATE POLICY bot_setting_write_scope ON public."BotSetting" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ((public.app_request_context() = 'signup' AND "businessId" = public.app_context_business_id()) OR
    ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN')));
CREATE POLICY bot_setting_update_scope ON public."BotSetting" FOR UPDATE TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'))
  WITH CHECK ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY bot_setting_migration_access ON public."BotSetting" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY faq_read_scope ON public."FAQ" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker USING ("businessId" = public.app_context_business_id());
CREATE POLICY faq_insert_scope ON public."FAQ" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY faq_update_scope ON public."FAQ" FOR UPDATE TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'))
  WITH CHECK ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY faq_delete_scope ON public."FAQ" FOR DELETE TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY faq_migration_access ON public."FAQ" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY channel_read_scope ON public."WhatsAppChannel" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND (
    current_user <> 'whatsapp_ai_worker' OR id = public.app_context_channel_id()
  ));
CREATE POLICY channel_insert_scope ON public."WhatsAppChannel" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY channel_update_scope ON public."WhatsAppChannel" FOR UPDATE TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'))
  WITH CHECK ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY channel_delete_scope ON public."WhatsAppChannel" FOR DELETE TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY channel_migration_access ON public."WhatsAppChannel" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
CREATE POLICY channel_worker_resolver_select ON public."WhatsAppChannel" FOR SELECT TO whatsapp_ai_worker_owner USING (true);
CREATE POLICY channel_ingress_resolver_select ON public."WhatsAppChannel" FOR SELECT TO whatsapp_ai_ingress_owner USING (true);
CREATE POLICY channel_operations_select ON public."WhatsAppChannel" FOR SELECT TO whatsapp_ai_runtime
  USING (public.app_request_context() = 'operations');

-- Knowledge rows are business-owned; child chunks must match their parent business.
CREATE POLICY knowledge_document_read_scope ON public."KnowledgeDocument" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id());
CREATE POLICY knowledge_document_insert_scope ON public."KnowledgeDocument" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY knowledge_document_update_scope ON public."KnowledgeDocument" FOR UPDATE TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'))
  WITH CHECK ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY knowledge_document_delete_scope ON public."KnowledgeDocument" FOR DELETE TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY knowledge_document_migration_access ON public."KnowledgeDocument" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY knowledge_chunk_read_scope ON public."KnowledgeChunk" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id());
CREATE POLICY knowledge_chunk_insert_scope ON public."KnowledgeChunk" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND EXISTS (SELECT 1 FROM public."KnowledgeDocument" AS d WHERE d.id = "documentId" AND d."businessId" = "businessId"));
CREATE POLICY knowledge_chunk_delete_scope ON public."KnowledgeChunk" FOR DELETE TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY knowledge_chunk_migration_access ON public."KnowledgeChunk" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

-- Conversations and messages. Related business/channel IDs must agree on every write.
CREATE POLICY conversation_read_scope ON public."Conversation" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING (("businessId" = public.app_context_business_id() AND (
      current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN') OR
      (public.app_context_role() = 'AGENT' AND "assignedToUserId" = public.app_context_user_id())
    )));
CREATE POLICY conversation_insert_scope ON public."Conversation" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK ("businessId" = public.app_context_business_id() AND ("whatsappChannelId" IS NULL OR EXISTS (
    SELECT 1 FROM public."WhatsAppChannel" ch WHERE ch.id = "whatsappChannelId" AND ch."businessId" = "businessId"
  )));
CREATE POLICY conversation_update_scope ON public."Conversation" FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR
    public.app_context_role() IN ('OWNER', 'ADMIN') OR (public.app_context_role() = 'AGENT' AND "assignedToUserId" = public.app_context_user_id())))
  WITH CHECK ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR
    public.app_context_role() IN ('OWNER', 'ADMIN') OR (public.app_context_role() = 'AGENT' AND "assignedToUserId" = public.app_context_user_id()))
    AND ("whatsappChannelId" IS NULL OR EXISTS (SELECT 1 FROM public."WhatsAppChannel" ch WHERE ch.id = "whatsappChannelId" AND ch."businessId" = "businessId")));
CREATE POLICY conversation_migration_access ON public."Conversation" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
CREATE POLICY conversation_worker_resolver_select ON public."Conversation" FOR SELECT TO whatsapp_ai_worker_owner USING (true);

CREATE POLICY message_read_scope ON public."Message" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND EXISTS (
    SELECT 1 FROM public."Conversation" c WHERE c.id = "conversationId" AND c."businessId" = "businessId"
  ));
CREATE POLICY message_insert_scope ON public."Message" FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK ("businessId" = public.app_context_business_id() AND EXISTS (
    SELECT 1 FROM public."Conversation" c WHERE c.id = "conversationId" AND c."businessId" = "businessId"
      AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN') OR
        (public.app_context_role() = 'AGENT' AND c."assignedToUserId" = public.app_context_user_id()))
  ) AND ("whatsappChannelId" IS NULL OR EXISTS (
    SELECT 1 FROM public."WhatsAppChannel" ch WHERE ch.id = "whatsappChannelId" AND ch."businessId" = "businessId"
  )));
CREATE POLICY message_update_scope ON public."Message" FOR UPDATE TO whatsapp_ai_worker USING ("businessId" = public.app_context_business_id())
  WITH CHECK ("businessId" = public.app_context_business_id());
CREATE POLICY message_migration_access ON public."Message" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
CREATE POLICY message_worker_resolver_select ON public."Message" FOR SELECT TO whatsapp_ai_worker_owner USING (true);
CREATE POLICY message_operations_select ON public."Message" FOR SELECT TO whatsapp_ai_runtime
  USING (public.app_request_context() = 'operations');
CREATE POLICY message_operations_update ON public."Message" FOR UPDATE TO whatsapp_ai_runtime
  USING (public.app_request_context() = 'operations') WITH CHECK (public.app_request_context() = 'operations');

CREATE POLICY lead_read_scope ON public."Lead" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN')));
CREATE POLICY lead_insert_scope ON public."Lead" FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN'))
    AND ("conversationId" IS NULL OR EXISTS (SELECT 1 FROM public."Conversation" c WHERE c.id = "conversationId" AND c."businessId" = "businessId")));
CREATE POLICY lead_update_scope ON public."Lead" FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN')))
  WITH CHECK ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN'))
    AND ("conversationId" IS NULL OR EXISTS (SELECT 1 FROM public."Conversation" c WHERE c.id = "conversationId" AND c."businessId" = "businessId")));
CREATE POLICY lead_migration_access ON public."Lead" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY booking_read_scope ON public."BookingRequest" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN')));
CREATE POLICY booking_insert_scope ON public."BookingRequest" FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN'))
    AND ("conversationId" IS NULL OR EXISTS (SELECT 1 FROM public."Conversation" c WHERE c.id = "conversationId" AND c."businessId" = "businessId")));
CREATE POLICY booking_update_scope ON public."BookingRequest" FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN')))
  WITH CHECK ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN'))
    AND ("conversationId" IS NULL OR EXISTS (SELECT 1 FROM public."Conversation" c WHERE c.id = "conversationId" AND c."businessId" = "businessId")));
CREATE POLICY booking_migration_access ON public."BookingRequest" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);

CREATE POLICY audit_read_scope ON public."AuditLog" FOR SELECT TO whatsapp_ai_runtime
  USING ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY audit_insert_scope ON public."AuditLog" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("businessId" = public.app_context_business_id() AND ("userId" IS NULL OR "userId" = public.app_context_user_id()));
CREATE POLICY audit_worker_insert ON public."AuditLog" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK ("businessId" = public.app_context_business_id());
CREATE POLICY audit_migration_access ON public."AuditLog" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
CREATE POLICY audit_operations_insert ON public."AuditLog" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK (public.app_request_context() = 'operations');

CREATE POLICY usage_record_read_scope ON public."AIUsageRecord" FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND public.app_context_role() IN ('OWNER', 'ADMIN'));
CREATE POLICY usage_record_insert_scope ON public."AIUsageRecord" FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY usage_record_worker_select ON public."AIUsageRecord" FOR SELECT TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY usage_record_migration_access ON public."AIUsageRecord" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
CREATE POLICY usage_record_operations_select ON public."AIUsageRecord" FOR SELECT TO whatsapp_ai_runtime
  USING (public.app_request_context() = 'operations');

-- Jobs are a cross-tenant control plane for one dedicated worker identity. Other tables remain tenant scoped.
CREATE POLICY outbound_runtime_read_scope ON public."OutboundMessageJob" FOR SELECT TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY outbound_runtime_insert_scope ON public."OutboundMessageJob" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND EXISTS (SELECT 1 FROM public."Business" b WHERE b.id = "businessId" AND b."organizationId" = "organizationId")
    AND EXISTS (SELECT 1 FROM public."WhatsAppChannel" ch WHERE ch.id = "channelId" AND ch."businessId" = "businessId")
    AND EXISTS (SELECT 1 FROM public."Conversation" c WHERE c.id = "conversationId" AND c."businessId" = "businessId" AND c."whatsappChannelId" = "channelId")
    AND EXISTS (SELECT 1 FROM public."Message" m WHERE m.id = "messageId" AND m."businessId" = "businessId" AND m."conversationId" = "conversationId" AND m."whatsappChannelId" = "channelId"));
CREATE POLICY outbound_runtime_update_scope ON public."OutboundMessageJob" FOR UPDATE TO whatsapp_ai_runtime
  USING ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id())
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id());
CREATE POLICY outbound_worker_queue_access ON public."OutboundMessageJob" FOR ALL TO whatsapp_ai_worker USING (true) WITH CHECK (true);
CREATE POLICY outbound_worker_resolver_select ON public."OutboundMessageJob" FOR SELECT TO whatsapp_ai_worker_owner USING (true);
CREATE POLICY outbound_migration_access ON public."OutboundMessageJob" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
CREATE POLICY outbound_operations_select ON public."OutboundMessageJob" FOR SELECT TO whatsapp_ai_runtime
  USING (public.app_request_context() = 'operations');
CREATE POLICY outbound_operations_update ON public."OutboundMessageJob" FOR UPDATE TO whatsapp_ai_runtime
  USING (public.app_request_context() = 'operations') WITH CHECK (public.app_request_context() = 'operations');

CREATE POLICY webhook_worker_queue_access ON public."WebhookEvent" FOR SELECT TO whatsapp_ai_worker USING (true);
CREATE POLICY webhook_worker_update_queue ON public."WebhookEvent" FOR UPDATE TO whatsapp_ai_worker USING (true) WITH CHECK (true);
CREATE POLICY webhook_ingress_owner_select ON public."WebhookEvent" FOR SELECT TO whatsapp_ai_ingress_owner USING (true);
CREATE POLICY webhook_ingress_owner_insert ON public."WebhookEvent" FOR INSERT TO whatsapp_ai_ingress_owner WITH CHECK (true);
CREATE POLICY webhook_ingress_owner_update ON public."WebhookEvent" FOR UPDATE TO whatsapp_ai_ingress_owner USING (true) WITH CHECK (true);
CREATE POLICY webhook_migration_access ON public."WebhookEvent" FOR ALL TO whatsapp_ai_migrator USING (true) WITH CHECK (true);
CREATE POLICY webhook_operations_select ON public."WebhookEvent" FOR SELECT TO whatsapp_ai_runtime
  USING (public.app_request_context() = 'operations');
CREATE POLICY webhook_operations_update ON public."WebhookEvent" FOR UPDATE TO whatsapp_ai_runtime
  USING (public.app_request_context() = 'operations') WITH CHECK (public.app_request_context() = 'operations');

-- Related user profiles are readable only by their owner or organization managers.
-- AIUsageCounter, RateLimitCounter and WorkerHeartbeat are platform/control-plane tables, not tenant data.

-- No client role inherits privileges from function owners.
GRANT SELECT, INSERT, UPDATE ON public."Organization", public."OrganizationMember", public."Business",
  public."BotSetting", public."FAQ", public."WhatsAppChannel", public."KnowledgeDocument", public."KnowledgeChunk",
  public."Conversation", public."Message", public."Lead", public."BookingRequest", public."AuditLog",
  public."AIUsageRecord", public."OutboundMessageJob", public."User" TO whatsapp_ai_runtime;
REVOKE ALL ON public."WebhookEvent" FROM whatsapp_ai_runtime;
GRANT SELECT, UPDATE ON public."WebhookEvent" TO whatsapp_ai_runtime;
REVOKE ALL ON public."User", public."Organization", public."OrganizationMember" FROM whatsapp_ai_worker;
REVOKE ALL ON public."WebhookEvent" FROM whatsapp_ai_worker;
GRANT SELECT, UPDATE ON public."WebhookEvent" TO whatsapp_ai_worker;

-- All tenant/control rows are covered by policies before RLS is enabled and forced.
ALTER TABLE public."User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Organization" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OrganizationMember" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Business" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BotSetting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."FAQ" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."WhatsAppChannel" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."KnowledgeDocument" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."KnowledgeChunk" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Conversation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Message" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."Lead" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."BookingRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."AuditLog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."AIUsageRecord" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."OutboundMessageJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public."WebhookEvent" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public."User" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."Organization" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."OrganizationMember" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."Business" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."BotSetting" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."FAQ" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."WhatsAppChannel" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."KnowledgeDocument" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."KnowledgeChunk" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."Conversation" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."Message" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."Lead" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."BookingRequest" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."AuditLog" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."AIUsageRecord" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."OutboundMessageJob" FORCE ROW LEVEL SECURITY;
ALTER TABLE public."WebhookEvent" FORCE ROW LEVEL SECURITY;

COMMIT;
