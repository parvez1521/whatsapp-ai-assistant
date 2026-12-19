# Workflow condition builder

The workflow node editor now renders the existing expression format as a point-and-click recursive AND/OR builder. It supports compatible field/operator lists, typed boolean/number/text controls, nested groups, preview, validation messages, four group levels, and eight children per group. Removal is disabled when it would leave a group empty. Schema validation remains authoritative; no JSON migration was made, and legacy `knowledge_confidence` plus `greater_than_or_equal` expressions remain accepted.

Fields without a runtime source are omitted from evaluation context and return `unknown`, which follows the false branch while retaining the unknown result in execution history.

Checks run: TypeScript and focused condition tests. Browser keyboard/touch/responsive QA is still outstanding.
