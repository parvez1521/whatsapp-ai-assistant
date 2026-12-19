# Workflow editor 1024px and responsive QA

## Browser run

Added a Playwright regression spec using a new synthetic owner/workspace created only in the isolated `wa-phase632` database. The fixture was cleaned by exact recorded user, organization, business and workflow IDs after the run. No migration, provider call, WhatsApp send or production data was involved.

The browser opened the actual workflow editor, selected the AI node, verified the properties and keyboard connection controls, checked Save/Publish access, inspected destination-select bounds, and opened the publish dialog at each viewport. It also checked document width, editor/sidebar right edges, property content width, dialog bounds, and page scrolling.

| Viewport | Result |
| --- | --- |
| 1440px | Passed |
| 1024px | Passed; properties panel and selected-node settings fully within the viewport |
| 768px | Passed |
| 390px | Passed; no page-level horizontal overflow |
| 320px | Passed |

The run found an unbroken long email string in the shared app header could extend the page by a few pixels on mobile. The email now uses `break-all`; all five viewport checks passed afterward.

## Fresh 1024px evidence

- [1024px publish dialog](phase6-3a5-browser-qa/workflow-editor-1024-phase635.png)
- [1024px selected-node properties](phase6-3a5-browser-qa/workflow-editor-properties-1024-phase635.png)

Both screenshots were visually inspected. The properties panel, destination select, step name, explanatory text, validation status, top toolbar, and dialog fit are visible without clipping. The node canvas remains usable and the page scrolls vertically.
