# Contact tags and filters

## Implemented

- Tenant-owned contacts are created/upserted from inbound WhatsApp conversations and linked to conversations.
- Owners/admins manage business tags; authorized team members assign or remove tags.
- Tag names are normalized case-insensitively and assignments are idempotent.
- Contact search/tag filtering and conversation tag filtering are tenant-scoped.
- Workflow nodes can add/remove a tag and branch on whether a contact has a tag.
- Contact, tag, and assignment tables use RLS and FORCE RLS. The schema guard currently reports 27 tenant tables.

## Not yet implemented

Tag changes do not emit persisted workflow events, so “tag added” and “tag removed” trigger types are not available. The only workflow entry point is still an inbound message.

## Verification

`lib/database/contact-tags.integration.test.ts` covers create/update/delete, assignments, filtering, duplicate handling, tenant isolation, and permissions against the scratch PostgreSQL database.
