# PostgreSQL RLS Rollback

This is a manual recovery procedure for a local database if an application regression requires disabling RLS. It does not delete or rewrite application rows. Take a fresh backup first and run only against the intended local database. Do not use this procedure to roll back a public/production deployment.

Run as the dedicated migration/admin connection with the app stopped. Drop policies before disabling RLS; keep the SECURITY DEFINER functions and role provisioning until all policy dependencies are removed. Verify the target database name from the connection string before execution.

```sql
BEGIN;

-- Tenant and control policies. Removing the migration policies is safe only
-- while the schema owner is the executing role.
DO $$
DECLARE p record;
BEGIN
  FOR p IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = ANY (ARRAY[
        'User','Organization','OrganizationMember','Business','BotSetting','FAQ','WhatsAppChannel',
        'KnowledgeDocument','KnowledgeChunk','Conversation','Message','Lead','BookingRequest','AuditLog',
        'AIUsageRecord','AIUsageCounter','OutboundMessageJob','WebhookEvent'
      ])
  LOOP
    EXECUTE format('DROP POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);
  END LOOP;
END $$;

ALTER TABLE public."User" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."Organization" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."OrganizationMember" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."Business" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."BotSetting" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."FAQ" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."WhatsAppChannel" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."KnowledgeDocument" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."KnowledgeChunk" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."Conversation" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."Message" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."Lead" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."BookingRequest" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."AuditLog" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."AIUsageRecord" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."AIUsageCounter" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."OutboundMessageJob" NO FORCE ROW LEVEL SECURITY;
ALTER TABLE public."WebhookEvent" NO FORCE ROW LEVEL SECURITY;

ALTER TABLE public."User" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."Organization" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."OrganizationMember" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."Business" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."BotSetting" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."FAQ" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."WhatsAppChannel" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."KnowledgeDocument" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."KnowledgeChunk" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."Conversation" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."Message" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."Lead" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."BookingRequest" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."AuditLog" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."AIUsageRecord" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."AIUsageCounter" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."OutboundMessageJob" DISABLE ROW LEVEL SECURITY;
ALTER TABLE public."WebhookEvent" DISABLE ROW LEVEL SECURITY;

COMMIT;
```

The procedure intentionally retains narrow function ownership, grants, and owner roles so application authentication, worker resolution, and webhook ingress remain operable. Reverting those changes requires an audited follow-up migration; do not drop function-owner roles while functions remain owned by them. Re-enable RLS only through the tested forward migrations after the triggering defect is fixed.
