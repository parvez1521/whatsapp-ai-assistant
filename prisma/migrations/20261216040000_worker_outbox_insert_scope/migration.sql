BEGIN;
DROP POLICY outbound_worker_queue_access ON public."OutboundMessageJob";
CREATE POLICY outbound_worker_queue_select ON public."OutboundMessageJob" FOR SELECT TO whatsapp_ai_worker USING (true);
CREATE POLICY outbound_worker_queue_update ON public."OutboundMessageJob" FOR UPDATE TO whatsapp_ai_worker USING (true) WITH CHECK (true);
CREATE POLICY outbound_worker_insert_scope ON public."OutboundMessageJob" FOR INSERT TO whatsapp_ai_worker
  WITH CHECK (
    "organizationId" = public.app_context_organization_id()
    AND "businessId" = public.app_context_business_id()
    AND EXISTS (SELECT 1 FROM public."Business" b WHERE b.id = "businessId" AND b."organizationId" = "organizationId")
    AND EXISTS (SELECT 1 FROM public."WhatsAppChannel" ch WHERE ch.id = "channelId" AND ch."businessId" = "businessId")
    AND EXISTS (SELECT 1 FROM public."Conversation" c WHERE c.id = "conversationId" AND c."businessId" = "businessId" AND c."whatsappChannelId" = "channelId")
    AND EXISTS (SELECT 1 FROM public."Message" m WHERE m.id = "messageId" AND m."businessId" = "businessId" AND m."conversationId" = "conversationId" AND m."whatsappChannelId" = "channelId")
  );
COMMIT;
