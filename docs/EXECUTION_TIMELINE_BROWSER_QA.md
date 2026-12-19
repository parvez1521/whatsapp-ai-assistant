# Execution timeline browser QA

## Verified actual persisted run

A synthetic owner opened the history page and expanded an execution produced by the workflow executor. The run includes an incoming message trigger, keyword condition/true branch, CRM lead capture, team notification, and completion. All nodes and summaries came from `AutomationExecution` and `AutomationExecutionStep`; no decorative step rows were inserted by the page.

Verified in the browser: execution ID, workflow name and published v1, trigger message, correlation ID, external WhatsApp-message source, root causality/depth, timestamps, duration, attempts, ordered node status, condition branch, CRM lead result, notification recipient/result summary, and sensitive-content warning. The retry fixture also displayed persisted failed/succeeded nodes and retry/recovery events. CRM and notification actions did not send a WhatsApp message.

The event trigger history uses the same expandable details component; causal event metadata is included when present. [390px expanded screenshot](phase6-3a3-browser-qa/history-expanded-390.png) and [1440px expanded screenshot](phase6-3a3-browser-qa/history-expanded-1440.png).

## Remaining acceptance gaps

The browser fixture intentionally did not call a paid AI provider, so it does not contain an AI operation, an actual confidence result, or knowledge source references. It also did not create a real persisted recursive chain to inspect the loop-detection panel. Thus this is a database-backed timeline for trigger → condition/branch → CRM → notification → completion, but not the brief's full AI/knowledge/loop timeline. These items remain incomplete and must not be represented as passed.
