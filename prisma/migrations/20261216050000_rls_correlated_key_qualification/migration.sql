BEGIN;

DROP POLICY user_read_self ON public."User";
CREATE POLICY user_read_self ON public."User" FOR SELECT TO whatsapp_ai_runtime
  USING (id = public.app_context_user_id() OR (
    public.app_context_role() IN ('OWNER', 'ADMIN') AND EXISTS (
      SELECT 1 FROM public."OrganizationMember" AS m
      WHERE m."userId" = public."User".id
        AND m."organizationId" = public.app_context_organization_id()
    )
  ));

DROP POLICY organization_read_member ON public."Organization";
CREATE POLICY organization_read_member ON public."Organization" FOR SELECT TO whatsapp_ai_runtime
  USING (
    (public.app_request_context() = 'signup' AND id = public.app_context_organization_id())
    OR (id = public.app_context_organization_id() AND EXISTS (
      SELECT 1 FROM public."OrganizationMember" AS m
      WHERE m."organizationId" = public."Organization".id
        AND m."userId" = public.app_context_user_id()
    ))
  );

COMMIT;
