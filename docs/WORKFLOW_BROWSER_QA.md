# Workflow browser QA

QA used the connected Playwright browser against the local Next development server and a temporary synthetic workspace. No WhatsApp provider send was made.

## Exercised

- Sign-up and tenant dashboard rendering.
- Automation listing and six starter cards.
- Salon starter creation, connected nodes, booking configuration, simulation trace, save draft, publish v1, activate, publish v2, activate v2, rollback to v1, and execution-history empty state.
- Responsive editor screenshots at 1440, 1024, 768, 390, and 320 CSS pixels. At each viewport, document scroll width equaled viewport width.
- At 390/320, the editor hides bottom navigation so it does not cover canvas interaction; elsewhere the mobile nav scrolls horizontally rather than overlapping labels.
- Screenshots are under `docs/phase6-1-browser-qa/`.

## Defect found and fixed

The signed-in dashboard initially failed because client navigation imported `lib/queue/operations`, which imports server environment configuration. The browser reported a Zod environment error. `isOperationsAdmin` is now evaluated in the server layout and passed as a boolean to client navigation. Fresh dashboard and automation page loads then rendered with no page errors.

The browser session retained error-boundary messages from the original failed load; fresh page loads after the fix returned zero errors. React Flow development warnings appeared during live code edits; final production build is checked separately.
