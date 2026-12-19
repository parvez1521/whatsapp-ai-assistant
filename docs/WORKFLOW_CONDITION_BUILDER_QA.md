# Workflow condition builder QA

## Automated coverage

Registry-driven tests iterate every registered condition field and operator pair, verify unsupported combinations are rejected, and exercise the implemented operator semantics (including arrays and confidence boundaries). Existing evaluator tests cover nested AND/OR evaluation, unknown context, legacy confidence fields, empty groups, maximum group depth, and unsafe operators. The full unit/integration suite passed with these tests included.

## Browser coverage

The synthetic Chromium flow opened the condition editor, added an OR group, changed the group operator, verified the preview and valid-structure message, saved the draft, reloaded, and checked the persisted graph state. The earlier real browser review also checked the configuration panel on a selected node.

The browser flow does not exercise every field's value widget, every supported operator, condition execution results, empty/missing-value UI errors, or all recursive add/remove/reorder actions. Those are acceptance gaps; schema/evaluator test coverage is not equivalent to browser coverage. See [the testing report](PHASE_6_3A_5_TESTING_REPORT.md).
