# Workflow execution history

The history page is tenant-scoped and lists recent workflow name, pinned version indirectly through the execution relation, status, start time, duration, step labels/statuses, and sanitized error codes. Step summaries are concise; raw prompts and customer message copies are not recorded as execution details.

The page is not yet a complete execution-detail timeline: it does not expose trigger payload summaries, node input/output details, knowledge references, outbox links, retry history, or a dedicated failed-node timeline. A safe manual retry UI and retry-eligibility validation are also absent. Do not retry an ambiguous external send; the outbox's existing ambiguity handling remains authoritative.
