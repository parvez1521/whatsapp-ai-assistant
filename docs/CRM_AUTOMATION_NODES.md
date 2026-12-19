# CRM automation nodes

## Available

- **Capture or update lead** reuses the receptionist lead upsert. It links the record to the current conversation/business, uses current customer name and phone, and updates an open lead by conversation or phone instead of duplicating it. The optional enquiry category populates `serviceNeeded`.
- **Update lead** targets the latest lead linked to the current conversation. It can update category and/or status (`NEW`, `CONTACTED`, `CLOSED`). It fails permanently when no linked lead exists rather than creating an unexpected record.

Worker actions execute under `withWorkerChannelContext` with business and conversation constraints. Writes are idempotent under webhook replay and do not create customer-visible messages.

## Still open

There is no first-class Contact model or business tag catalog. Contact tags, tag conditions/filtering, internal notes, assignment actions, customer detail changes, and statuses outside the actual Prisma enum are not available. Existing Owner/Admin web APIs remain the path for manual lead status and conversation assignment. Phase 6.1 does not add fictional `QUALIFIED`, `CONVERTED`, or `LOST` lead states.
