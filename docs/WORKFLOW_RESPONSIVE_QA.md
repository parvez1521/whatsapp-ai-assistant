# Phase 6.3A.4 Responsive Browser QA

## Viewports

Workflow editor, expanded AI execution history, expanded loop panel, resolved conversation, and ambiguous-send conversation were inspected at 1440×1000, 1024×900, 768×1024, 390×844, and 320×700 CSS pixels. All inspected pages reported `documentElement.scrollWidth === innerWidth` after fixes.

The workflow simulation was submitted from the editor and the returned result contained the real synthetic source chunk. The execution-history rows were expanded to inspect both persisted AI evidence and loop evidence. The conversation page displayed the delivered reconciliation event and, for ambiguous messages, disabled the reply field and send button.

The first mobile sweep found two issues: long channel IDs overflowed the conversation header, and the horizontally scrollable mobile navigation extended the document width. Long descriptions now wrap and the navigation rail is clipped by its viewport wrapper. The five-width sweep then reported no document overflow.

## Screenshot evidence

The [browser QA directory](phase6-3a4-browser-qa/) contains screenshots for all five widths for the editor, AI history, loop history, delivered conversation, and ambiguous conversation.

## Interaction coverage and limits

Verified in the browser: published workflow state, test panel, simulation input and run, simulation output and source references, history expansion, loop alert contents, AI result detail, delivered message timeline, ambiguous warning, disabled reply controls, and server-side retry rejection. Tenant B's direct request for tenant A's conversation returned the not-found page, and tenant B's execution history contained no tenant A fixture.

This run did not exercise every editor mutation flow (connection creation, delete confirmation, save/publish confirmation), every condition-builder input/operator combination, notification dropdown read state, or keyboard drag/pan interactions. Those are recorded as remaining browser interaction coverage rather than inferred from responsive screenshots.
