# Phase 6.3A.2 responsive screenshots

Screenshots were captured in Playwright from the production build running in the isolated Compose app, before the synthetic owner and workspace were removed. The pages are the holiday settings manager and workflow editor. `body.scrollWidth` matched the viewport at all five sizes. The editor canvas remained within the viewport; the narrow mobile navigation is horizontally scrollable.

| Viewport | Holiday settings | Workflow editor |
| ---: | --- | --- |
| 1440px | [Screenshot](holidays-1440.png) | [Screenshot](editor-1440.png) |
| 1024px | [Screenshot](holidays-1024.png) | [Screenshot](editor-1024.png) |
| 768px | [Screenshot](holidays-768.png) | [Screenshot](editor-768.png) |
| 390px | [Screenshot](holidays-390.png) | [Screenshot](editor-390.png) |
| 320px | [Screenshot](holidays-320.png) | [Screenshot](editor-320.png) |

These captures do not cover retry controls, execution timeline, notification dropdown, keyboard navigation, every dialog, or loading/error states. Those remain outside the completed visual QA scope.
