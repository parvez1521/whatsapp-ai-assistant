# Webhook Ingress Security

The handler verifies the Meta HMAC signature on the raw request bytes before parsing and persistence, validates the normalized payload, and uses `WEBHOOK_INGRESS_DATABASE_URL`. The ingress credential has no direct table/sequence privileges; it can only execute `public.ingest_meta_webhook`.

The fixed SECURITY DEFINER function has a fixed `search_path`, a NOLOGIN owner, and explicit `SELECT`/`INSERT`/`UPDATE` privileges needed for phone-number mapping, deduplication, and queue persistence. It returns only event ID and duplicate status. Payloads are encrypted before storage; credentials are not returned. Unknown channel IDs are handled without exposing business records. Actual ingress-role tests cover direct privilege denial and function execution.

PostgreSQL grants PUBLIC function execution by default. The first catalog audit found owner changes had restored that ACL. Migration `20261216070000_revoke_public_definer_execute` now explicitly enters each NOLOGIN owner role and revokes PUBLIC after ownership transfer, then restores a narrow caller grant. The catalog guard checks ACLs rather than relying on migration text.
