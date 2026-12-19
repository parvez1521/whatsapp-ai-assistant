# Workflow runtime context

Customer language uses `detectLanguageWithConfidence`, a local heuristic that does not call a provider. Language is exposed only at confidence `>= 0.75`; the confidence value describes the heuristic only, not model confidence. English short text is deliberately below that threshold. Uncertain language and all unavailable confidence values are omitted and evaluate as `unknown`.

Business timezone, local datetime, local time, and day of week use the persisted `Business.timezone` with `Intl.DateTimeFormat`, including timezone/DST rules. Invalid or absent timezones yield unknown values. Opening hours are still stored as free text. A conservative parser supports complete weekday rows such as `Monday-Friday: 09:00-17:00`, `Closed` days, and overnight ranges. Unsupported formats, missing days, and absent schedules return unknown. The schema has no holiday/blocked-date model.

Validated model response confidence is now preserved as `responseConfidence` with source and timestamp, and later condition nodes in that execution can use it. It remains unavailable before an AI reply action completes. Intent confidence is not produced by the current detector. Retrieval scores are relevance scores, not calibrated confidence, and therefore remain unknown in confidence conditions. No scores are fabricated.
