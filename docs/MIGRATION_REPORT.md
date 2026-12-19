# Migration report

Date: 2026-12-14

## Plan and recovery

- Inspected Prisma schema and confirmed there was no migration history.
- Inspected the local PostgreSQL 17 database. All nine original application tables had zero rows.
- Created a custom-format PostgreSQL backup at `work/pre-multitenant-db-backup.dump` (mode 0600) before changing migration state.
- The backup is stored in the workspace `work/` directory, outside the source deliverable.
- Verified the existing live schema had no diff from the original Prisma schema.
- Added a baseline migration representing the original schema and marked it applied to the existing local database; baseline SQL is not replayed over an already populated database.
- Added an additive organization/membership migration. It creates one Organization per existing Business, adds the existing owner as OWNER, assigns `Business.organizationId`, then removes the old `ownerUserId` relation only after the owner identity has been preserved in OrganizationMember. FAQs, conversations, messages, leads, bookings, audit logs, and business settings are not dropped or rewritten.
- Added an optional conversation assignee field and foreign key.

## Applied state

`npm run prisma:migrate:deploy` applied `20261214001000_organizations_memberships`. `npm run prisma:migrate:status` reports the local database up to date, and the live schema diff against Prisma is empty. No production database was contacted.

The local DB had no preexisting business rows. A separate scratch database was created from the baseline, populated with a legacy user, business, bot settings, FAQ, conversation, message, lead, booking, and audit log, and migrated forward. The rehearsal confirmed all listed records remained and the owner received the OWNER membership.

## Phase 3 — WhatsApp channel migration

- Created a custom-format backup at `work/pre-phase3-db-backup.dump` before the local channel migration (mode 0600).
- Added `20261214002000_whatsapp_channels`: creates `WhatsAppChannel` and `WebhookEvent`, adds delivered/read statuses, message channel/idempotency/provider timestamp fields, and links conversations/messages to channels. Legacy business phone IDs/WABA/display numbers are copied to pending channels. The global token is deliberately not copied.
- Added `20261214003000_human_inbox_takeover`: adds human message role and conversation-level AI pause state.
- The first deployment attempt was rolled back after PostgreSQL rejected a malformed identifier quote in the backfill SQL. The migration was corrected and redeployed; the database confirmed rollback before retry, then both migrations applied successfully. No rows were lost.
- A scratch database restored from the pre-Phase-3 backup was populated with a legacy Business phone ID, conversation, and message. Both migrations deployed there; the channel was backfilled as `PENDING_CREDENTIALS`, conversation and message links were preserved, and no token was copied. The scratch database was dropped after verification.
- Database-backed tests ran after both migrations. No live Meta credentials or production database were used.
