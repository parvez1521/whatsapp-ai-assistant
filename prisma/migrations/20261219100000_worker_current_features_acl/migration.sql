BEGIN;
-- Restore narrowly scoped worker table privileges that were lost when the
-- role grant bootstrap script was extended for the contacts/workflow features.
-- FORCE RLS and the existing tenant/source policies remain authoritative.
GRANT SELECT, INSERT, UPDATE ON
  public."OrganizationMember", public."Contact", public."ContactTag",
  public."ContactTagAssignment", public."ConversationNote",
  public."ConversationAssignment", public."BusinessNotification",
  public."WorkflowRecoveryEvent", public."AutomationWorkflowVersion"
TO whatsapp_ai_worker;
GRANT DELETE ON public."ContactTagAssignment" TO whatsapp_ai_worker;
COMMIT;
