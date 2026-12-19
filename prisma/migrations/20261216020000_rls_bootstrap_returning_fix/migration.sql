BEGIN;
DROP POLICY organization_read_member ON public."Organization";
CREATE POLICY organization_read_member ON public."Organization" FOR SELECT TO whatsapp_ai_runtime
  USING (
    (public.app_request_context() = 'signup' AND id = public.app_context_organization_id())
    OR (id = public.app_context_organization_id() AND EXISTS (
      SELECT 1 FROM public."OrganizationMember" AS m
      WHERE m."organizationId" = id AND m."userId" = public.app_context_user_id()
    ))
  );
COMMIT;
