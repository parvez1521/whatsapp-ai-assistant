# Workflow versioning

`AutomationWorkflow.draftDefinition` is the editable graph. Publishing validates that graph and inserts a new `AutomationWorkflowVersion` with the next monotonically increasing version number. A published version row is immutable for application roles. Draft edits after publishing do not change the published copy.

Activation selects a published version number in `activeVersion` and marks the workflow `ACTIVE`. Activating an older published version is the rollback mechanism; it creates no new version. Pausing changes workflow status to `DISABLED`; reactivation requires selecting a published version again. Existing executions retain their foreign key to the version that started them.

Publishing and activation require a valid tenant context and Owner/Admin permission. History resolves within the same tenant. Concurrent publishes are not currently serialized with a dedicated lock; if concurrent editing becomes a supported workflow, add a database uniqueness/transaction strategy and surface version conflicts in the API.
