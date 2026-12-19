# Manual workflow retry

Owners/admins can retry eligible failures from execution history. The API checks the pinned active version, failure category, attempt/backoff limits, takeover state, original inbound message, and outbound ambiguity. Ambiguous provider outcomes are not retried.

The route records audit and recovery events, then uses a restricted tenant-context compare-and-swap to transition FAILED to RUNNING. Runtime role updates are column-restricted and RLS permits this transition only in the authorized retry context. Agents, dead-letter failures, and permanent errors cannot use the control.

Browser verification of the retry UI remains outstanding; database integration tests cover authorization and state changes.
