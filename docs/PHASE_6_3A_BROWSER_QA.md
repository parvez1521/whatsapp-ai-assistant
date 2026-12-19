# Phase 6.3A browser QA

Tested against an isolated Compose app and its dedicated PostgreSQL volume with synthetic accounts and conversation. No WhatsApp message was sent.

- Created a private note on a real synthetic conversation. It appeared in Internal notes while Messages remained empty.
- Owner assigned Agent 1, then reassigned Agent 2. Both assignments and actors appeared in history.
- Agent 2 opened the assigned thread. Agent 1 received the tenant-safe not-found page after reassignment; an agent assignment API request returned HTTP 403.
- Desktop and 390px mobile layouts were inspected. The mobile navigation overlap found during inspection was corrected.
- Note edit/delete is not available in the current UI. Retry and execution timeline browser behavior were not tested.

Screenshots: [Note desktop](phase6-3a-browser-qa/conversation-note-desktop.png), [Assignment history desktop](phase6-3a-browser-qa/assignment-desktop.png), [Assignment history mobile](phase6-3a-browser-qa/assignment-mobile.png).

Synthetic users, organizations, conversation, and rate-limit entries were deleted after testing. The isolated PostgreSQL volume was retained without containers.
