-- Contact-tag removal runs in the restricted workflow worker transaction. RLS
-- continues to scope the delete to the active business context.
GRANT DELETE ON TABLE public."ContactTagAssignment" TO whatsapp_ai_worker;
