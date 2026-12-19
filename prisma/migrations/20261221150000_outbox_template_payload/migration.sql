BEGIN;

ALTER TABLE public."OutboundMessageJob"
  ADD COLUMN "payload" jsonb;

COMMIT;
