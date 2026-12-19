# Workflow conditions

`lib/automation/conditions.ts` validates bounded expression trees with `AND`/`OR`, explicit operators, and a maximum depth of four. Evaluation is deterministic, uses tenant-scoped context, never evaluates JavaScript or builds dynamic SQL, and treats missing values safely. Branch decisions are recorded in execution history.

Available context includes contact existence/tag presence, lead and booking status, message type, channel configuration, assignment, AI setting, and human takeover. Customer language, knowledge retrieval confidence, and operating hours do not yet have reliable runtime sources.

The editor currently exposes validated JSON instead of the requested visual group/field/operator builder; the condition feature is incomplete.
