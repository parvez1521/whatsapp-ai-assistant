# Workflow notification QA

## Browser verified

The isolated Chromium test ran the inbox at 390 pixels. Synthetic owner A saw two unread notifications, marked one read, marked the remaining item read, verified the count reached zero, and reloaded to confirm read state persisted. It then authenticated synthetic owner B in a separate clean browser context and confirmed the tenant's inbox displayed the empty state and zero unread. No real message or provider call was made. Screenshots show the unread and empty states.

## Backend coverage

Existing notification service integration tests verify recipient targeting, duplicate-delivery suppression, read persistence, correct per-recipient counts, and an empty view for another organization. RLS and tenant architecture guards passed. The browser test did not attempt to mark an A notification read while logged in as B, nor did it race concurrent read requests; those remain unverified interaction cases.

The inbox disables repeated updates while a request is pending, reports update errors, marks a linked item read when opened, and reconciles the visible unread count after the server confirms. See [the testing report](PHASE_6_3A_5_TESTING_REPORT.md) for full results and limits.
