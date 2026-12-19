# Workflow canvas keyboard accessibility

## Available interaction model

1. Tab to a React Flow step; use arrow keys to navigate focus between nodes and Enter to select a step and open its settings.
2. Use **Connect with keyboard** to select a destination and, for conditional nodes, a true/false output. **Create connection** applies graph compatibility checks.
3. Use **Delete node** for the selected step or **Delete selected connection** for a selected edge. Both actions request confirmation; Escape cancels.
4. Confirmation dialogs focus Cancel, contain Tab focus, and restore focus to the invoking control when dismissed.
5. Labeled fit/zoom controls and descriptive node, handle and edge labels are available.

## Evidence and limits

The recorded browser flow activated the connection action with Enter and verified Escape cancellation and focus restoration for publish and delete dialogs. Destination selection used Playwright's select helper, so the evidence is not a keyboard-only connection sequence. It did not verify full node traversal, keyboard configuration, canvas movement, zoom, destination selection with arrow keys, or the end-to-end keyboard delete sequence. The implementation provides keyboard actions, but full keyboard accessibility is not certified.

See the [interaction QA report](WORKFLOW_EDITOR_INTERACTION_QA.md), [Phase 6.3A.5.2 test report](PHASE_6_3A_5_2_TESTING_REPORT.md), and [acceptance audit](PHASE_6_3A_5_2_INITIAL_AUDIT.md).
