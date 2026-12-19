BEGIN;

-- The channel-scoped worker may validate only membership roles for its already resolved organization.
GRANT SELECT ON public."OrganizationMember" TO whatsapp_ai_worker;
CREATE POLICY member_worker_read_resolved_organization ON public."OrganizationMember" FOR SELECT TO whatsapp_ai_worker
  USING ("organizationId" = public.app_context_organization_id());

COMMIT;
