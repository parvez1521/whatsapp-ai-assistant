# Multi-tenant architecture

## Data model

```text
User --< OrganizationMember >-- Organization -- 1:1 -- Business --< tenant records
                                                \
                                                 Conversations -- optional Agent assignee
```

Users can join multiple organizations. Each organization has one primary Business profile initially. The membership join has a unique `(organizationId, userId)` key and stores `OWNER`, `ADMIN`, or `AGENT`. Existing business-owned records retain their `businessId`; each selected membership resolves its organization and primary business.

The schema leaves business-scoped WhatsApp channels as a follow-on model; the current Business still contains one WhatsApp phone ID. The long-term channel relation should be `Business 1:N WhatsAppChannel`, with each channel owning a unique phone number ID and encrypted credentials.

## Request context and isolation

- Auth.js JWTs carry the selected organization, business, and role for navigation. Organization switching uses Auth.js `update()`; the callback looks up `(userId, requested organizationId)` in the database before changing the signed token.
- Every protected API request re-reads the membership. It derives `businessId` from that membership instead of trusting browser-supplied organization or business IDs. Removed memberships lose access on the next request.
- Server-rendered app routes revalidate membership and business ownership in the same way.
- Tenant data queries use the live membership's `businessId`. Agents receive conversation reads scoped to `assignedToUserId` and can change status only on their assigned conversations.
- Members, roles, organization names, and conversation assignments are scoped by the active `organizationId`.

## Database defense

PostgreSQL RLS is not enabled. This app uses a shared Prisma connection and does not yet establish a transaction-scoped tenant setting for pooled connections. Adding partial RLS policies before every query path uses the same transaction context could block legitimate operations or create a false sense of isolation. Current isolation is server-side; implement and test transaction-bound RLS in a dedicated stage before relying on it as an additional boundary.

## Channels and business growth

Organization has one Business today; the unique `Business.organizationId` can be relaxed later if organizations need multiple business profiles. WhatsApp channels are a separate follow-on relation so one profile can connect multiple phone numbers without overloading Business fields.
