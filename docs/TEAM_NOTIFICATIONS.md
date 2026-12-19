# Team notifications

`BusinessNotification` is scoped to organization and business, with recipient-level read state and optional conversation, lead, or execution references. RLS is enabled and forced. Runtime users see only their own tenant notifications; the worker validates recipient membership. Stable recipient/event keys suppress duplicates.

The API and `/notifications` page support history, unread count, mark-one-read, and mark-all-read. The `conversation.notify_team` workflow action can target owners/admins or all members. No email or SMS provider was added.

Only explicit workflow notifications are generated today. Automatic new-lead, new-booking, support-request, assignment, workflow-failure, and appointment-pending notifications remain unimplemented.
