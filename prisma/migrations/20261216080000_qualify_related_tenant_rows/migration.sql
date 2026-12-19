BEGIN;

DROP POLICY knowledge_chunk_insert_scope ON public."KnowledgeChunk";
CREATE POLICY knowledge_chunk_insert_scope ON public."KnowledgeChunk" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("businessId" = public.app_context_business_id() AND public.app_context_role() IN ('OWNER', 'ADMIN')
    AND EXISTS (SELECT 1 FROM public."KnowledgeDocument" AS d
      WHERE d.id = public."KnowledgeChunk"."documentId"
        AND d."businessId" = public."KnowledgeChunk"."businessId"));

DROP POLICY conversation_insert_scope ON public."Conversation";
CREATE POLICY conversation_insert_scope ON public."Conversation" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK ("businessId" = public.app_context_business_id() AND ("whatsappChannelId" IS NULL OR EXISTS (
    SELECT 1 FROM public."WhatsAppChannel" AS ch
    WHERE ch.id = public."Conversation"."whatsappChannelId"
      AND ch."businessId" = public."Conversation"."businessId"
  )));

DROP POLICY conversation_update_scope ON public."Conversation";
CREATE POLICY conversation_update_scope ON public."Conversation" FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR
    public.app_context_role() IN ('OWNER', 'ADMIN') OR (public.app_context_role() = 'AGENT' AND "assignedToUserId" = public.app_context_user_id())))
  WITH CHECK ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR
    public.app_context_role() IN ('OWNER', 'ADMIN') OR (public.app_context_role() = 'AGENT' AND "assignedToUserId" = public.app_context_user_id()))
    AND ("whatsappChannelId" IS NULL OR EXISTS (SELECT 1 FROM public."WhatsAppChannel" AS ch
      WHERE ch.id = public."Conversation"."whatsappChannelId"
        AND ch."businessId" = public."Conversation"."businessId")));

DROP POLICY message_read_scope ON public."Message";
CREATE POLICY message_read_scope ON public."Message" FOR SELECT TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND EXISTS (
    SELECT 1 FROM public."Conversation" AS c
    WHERE c.id = public."Message"."conversationId"
      AND c."businessId" = public."Message"."businessId"
  ));

DROP POLICY message_insert_scope ON public."Message";
CREATE POLICY message_insert_scope ON public."Message" FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK ("businessId" = public.app_context_business_id() AND EXISTS (
    SELECT 1 FROM public."Conversation" AS c
    WHERE c.id = public."Message"."conversationId"
      AND c."businessId" = public."Message"."businessId"
      AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN') OR
        (public.app_context_role() = 'AGENT' AND c."assignedToUserId" = public.app_context_user_id()))
  ) AND ("whatsappChannelId" IS NULL OR EXISTS (
    SELECT 1 FROM public."WhatsAppChannel" AS ch
    WHERE ch.id = public."Message"."whatsappChannelId"
      AND ch."businessId" = public."Message"."businessId"
  )));

DROP POLICY lead_insert_scope ON public."Lead";
CREATE POLICY lead_insert_scope ON public."Lead" FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN'))
    AND ("conversationId" IS NULL OR EXISTS (SELECT 1 FROM public."Conversation" AS c
      WHERE c.id = public."Lead"."conversationId"
        AND c."businessId" = public."Lead"."businessId")));

DROP POLICY lead_update_scope ON public."Lead";
CREATE POLICY lead_update_scope ON public."Lead" FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN')))
  WITH CHECK ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN'))
    AND ("conversationId" IS NULL OR EXISTS (SELECT 1 FROM public."Conversation" AS c
      WHERE c.id = public."Lead"."conversationId"
        AND c."businessId" = public."Lead"."businessId")));

DROP POLICY booking_insert_scope ON public."BookingRequest";
CREATE POLICY booking_insert_scope ON public."BookingRequest" FOR INSERT TO whatsapp_ai_runtime, whatsapp_ai_worker
  WITH CHECK ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN'))
    AND ("conversationId" IS NULL OR EXISTS (SELECT 1 FROM public."Conversation" AS c
      WHERE c.id = public."BookingRequest"."conversationId"
        AND c."businessId" = public."BookingRequest"."businessId")));

DROP POLICY booking_update_scope ON public."BookingRequest";
CREATE POLICY booking_update_scope ON public."BookingRequest" FOR UPDATE TO whatsapp_ai_runtime, whatsapp_ai_worker
  USING ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN')))
  WITH CHECK ("businessId" = public.app_context_business_id() AND (current_user = 'whatsapp_ai_worker' OR public.app_context_role() IN ('OWNER', 'ADMIN'))
    AND ("conversationId" IS NULL OR EXISTS (SELECT 1 FROM public."Conversation" AS c
      WHERE c.id = public."BookingRequest"."conversationId"
        AND c."businessId" = public."BookingRequest"."businessId")));

DROP POLICY outbound_runtime_insert_scope ON public."OutboundMessageJob";
CREATE POLICY outbound_runtime_insert_scope ON public."OutboundMessageJob" FOR INSERT TO whatsapp_ai_runtime
  WITH CHECK ("organizationId" = public.app_context_organization_id() AND "businessId" = public.app_context_business_id()
    AND EXISTS (SELECT 1 FROM public."Business" AS b
      WHERE b.id = public."OutboundMessageJob"."businessId"
        AND b."organizationId" = public."OutboundMessageJob"."organizationId")
    AND EXISTS (SELECT 1 FROM public."WhatsAppChannel" AS ch
      WHERE ch.id = public."OutboundMessageJob"."channelId"
        AND ch."businessId" = public."OutboundMessageJob"."businessId")
    AND EXISTS (SELECT 1 FROM public."Conversation" AS c
      WHERE c.id = public."OutboundMessageJob"."conversationId"
        AND c."businessId" = public."OutboundMessageJob"."businessId"
        AND c."whatsappChannelId" = public."OutboundMessageJob"."channelId")
    AND EXISTS (SELECT 1 FROM public."Message" AS m
      WHERE m.id = public."OutboundMessageJob"."messageId"
        AND m."businessId" = public."OutboundMessageJob"."businessId"
        AND m."conversationId" = public."OutboundMessageJob"."conversationId"
        AND m."whatsappChannelId" = public."OutboundMessageJob"."channelId"));

DROP POLICY outbound_worker_insert_scope ON public."OutboundMessageJob";
CREATE POLICY outbound_worker_insert_scope ON public."OutboundMessageJob" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK ("organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND EXISTS (SELECT 1 FROM public."Business" AS b
      WHERE b.id = public."OutboundMessageJob"."businessId"
        AND b."organizationId" = public."OutboundMessageJob"."organizationId")
    AND EXISTS (SELECT 1 FROM public."WhatsAppChannel" AS ch
      WHERE ch.id = public."OutboundMessageJob"."channelId"
        AND ch."businessId" = public."OutboundMessageJob"."businessId")
    AND EXISTS (SELECT 1 FROM public."Conversation" AS c
      WHERE c.id = public."OutboundMessageJob"."conversationId"
        AND c."businessId" = public."OutboundMessageJob"."businessId"
        AND c."whatsappChannelId" = public."OutboundMessageJob"."channelId")
    AND EXISTS (SELECT 1 FROM public."Message" AS m
      WHERE m.id = public."OutboundMessageJob"."messageId"
        AND m."businessId" = public."OutboundMessageJob"."businessId"
        AND m."conversationId" = public."OutboundMessageJob"."conversationId"
        AND m."whatsappChannelId" = public."OutboundMessageJob"."channelId"));

COMMIT;
