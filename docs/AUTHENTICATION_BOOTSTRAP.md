# Authentication and Membership Bootstrap

Auth.js credentials and JWT callbacks use two distinct scopes:

1. Before identity is verified, credentials authorization performs the email lookup and password hash check. The user ID is not trusted until the password matches. This email lookup is an identity-bootstrap exception and cannot be placed in a user-ID context beforehand.
2. After password verification, membership selection runs in `withVerifiedUserContext`, which sets `app.user_id` transaction-locally, confirms the user row, and reads live memberships.
3. For an existing signed JWT, the callback reads membership using the verified token subject. A requested workspace must have a matching live membership. Failure clears the workspace claims.
4. User-facing requests call `withTenantContext`; the JWT organization claim is revalidated against the database before tenant work.

Membership removal therefore blocks the next tenant request even if an old JWT remains valid. Role changes are also live because authorization uses the membership row's current role. Organization selection from user input never substitutes for membership proof.

The user model has no suspended/disabled field. Password credentials can be rejected by changing the credential record, but there is no explicit disabled-account state to check yet. Signup remains a platform bootstrap flow that creates a user, organization, membership, business, and audit row; it is not a tenant repository operation.

## Tenant-facing database access

After credentials establish a verified user, active organization and business resolution run through the user-context or tenant-context transaction coordinator. Tenant repositories receive the transaction client and context that checked current membership. Organization listing/switching uses user-scoped discovery; mutations revalidate current OWNER/ADMIN membership in the write transaction. Signup remains the bounded first-tenant bootstrap exception.
