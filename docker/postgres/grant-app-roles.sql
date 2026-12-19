DO $$
DECLARE item record;
BEGIN
  FOR item IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations' LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO whatsapp_ai_runtime', item.tablename);
  END LOOP;
END $$;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO whatsapp_ai_runtime;
REVOKE ALL ON TABLE "_prisma_migrations" FROM whatsapp_ai_runtime, whatsapp_ai_worker;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM whatsapp_ai_worker;
GRANT SELECT, INSERT, UPDATE ON
  "Organization", "Business", "BotSetting", "FAQ", "WhatsAppChannel",
  "KnowledgeDocument", "KnowledgeChunk", "Conversation", "Message",
  "Lead", "BookingRequest", "BookingAppointment", "AuditLog", "AIUsageCounter", "AIUsageRecord",
  "WebhookEvent", "OutboundMessageJob", "WorkerHeartbeat", "RateLimitCounter",
  "OrganizationMember", "Contact", "ContactTag", "ContactTagAssignment",
  "ConversationNote", "ConversationAssignment", "BusinessNotification", "WorkflowRecoveryEvent",
  "AutomationWorkflow", "AutomationWorkflowVersion", "AutomationExecution", "AutomationExecutionStep", "DomainEvent"
TO whatsapp_ai_worker;
GRANT DELETE ON TABLE "ContactTagAssignment" TO whatsapp_ai_worker;
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO whatsapp_ai_worker;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM whatsapp_ai_ingress;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM whatsapp_ai_ingress;
GRANT USAGE ON SCHEMA public TO whatsapp_ai_ingress;
SET ROLE whatsapp_ai_ingress_owner;
GRANT EXECUTE ON FUNCTION public.ingest_meta_webhook(text, text, text, text[], integer, integer, text, text, text) TO whatsapp_ai_ingress;
RESET ROLE;

ALTER DEFAULT PRIVILEGES FOR ROLE whatsapp_ai_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO whatsapp_ai_runtime;
ALTER DEFAULT PRIVILEGES FOR ROLE whatsapp_ai_migrator IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO whatsapp_ai_runtime;
GRANT DELETE ON TABLE "RateLimitCounter" TO whatsapp_ai_worker;
GRANT SELECT ON TABLE "BusinessHoliday" TO whatsapp_ai_worker;
GRANT SELECT ON TABLE "BusinessScheduleRule" TO whatsapp_ai_worker;
GRANT SELECT ON TABLE "BusinessScheduleException" TO whatsapp_ai_worker;
GRANT SELECT ON TABLE "BookingSetting" TO whatsapp_ai_worker;
GRANT SELECT ON TABLE "WhatsAppTemplate" TO whatsapp_ai_worker;
GRANT SELECT, INSERT, UPDATE ON TABLE "WhatsAppOptIn" TO whatsapp_ai_worker;
GRANT SELECT, INSERT, UPDATE ON TABLE "TenantUsageCounter" TO whatsapp_ai_worker;
REVOKE UPDATE, DELETE ON TABLE "DomainEvent" FROM whatsapp_ai_runtime;
REVOKE DELETE ON TABLE "DomainEvent" FROM whatsapp_ai_worker;
