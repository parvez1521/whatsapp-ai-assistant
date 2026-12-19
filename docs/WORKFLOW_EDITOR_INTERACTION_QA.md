# Workflow editor interaction QA

## Browser verified in Phase 6.3A.5

The recorded Chromium flow verified a six-node/six-edge graph, invalid publish rejection, publish confirmation and successful publication, v2/v1 activation and rollback, a pointer-drag connection, keyboard connection action, independent edge deletion, node deletion cancellation/confirmation with dependent edges removed, save error/success feedback, unsaved navigation cancellation, and draft persistence after reload. It also checked that v1 remained live after draft edits and created/reloaded a nested AND/OR condition group.

The Playwright flow exercised notification unread count, mark-read, mark-all, persistence after reload, and a second tenant's empty notification list at 390px. Earlier screenshots cover editor widths 1440, 1024, 768, 390 and 320, plus the narrow publish/delete dialogs and condition/notification states.

## Phase 6.3A.5.2 follow-up

Reviewing the 1024px screenshot found that the properties panel was cut off by the previous grid's combined minimum widths. The editor grid now uses a flexible center track and narrower side tracks through 1120px. Lint, TypeScript, the full test suite and production build passed after the CSS change, but a fresh browser screenshot has not yet been captured; visual closure is still pending.

## Limits

- The saved published version was not compared field by field against its definition before and after draft changes.
- Save loading and duplicate-click behavior and server-side publish failure were not verified.
- The browser did not cover all condition widgets/operators/value validation, empty groups, group removal or nesting-depth limits.
- Notification cross-tenant mutation and duplicate/concurrent updates were not attempted in the browser.
- Full keyboard-only canvas navigation and responsive timeline/retry interaction coverage remain open.

See the [Phase 6.3A.5.2 audit](PHASE_6_3A_5_2_INITIAL_AUDIT.md), [testing report](PHASE_6_3A_5_2_TESTING_REPORT.md), and screenshots in [phase6-3a5-browser-qa](phase6-3a5-browser-qa/).
