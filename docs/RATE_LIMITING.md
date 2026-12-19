# Shared rate limiting

The active adapter uses `RateLimitCounter` in PostgreSQL. A single `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` atomically increments the HMAC-digested key, resets an expired window, and returns the counter state. Raw email/IP/org keys are not stored. On database errors it fails closed. This works across app instances sharing the same PostgreSQL database.

Sign-in keys include normalized account email; sign-up and webhook keys include the request IP; AI playground and human outbound writes include organization IDs. AI provider daily global and organization caps remain a separate feature-specific counter. Keep the hosting proxy configured to replace forwarding headers so IP limits cannot be spoofed.

The worker deletes expired rows in bounded batches on its cleanup interval. Counter growth is proportional to distinct active HMAC keys per window. Database load is one small write per limited request plus cleanup. A database outage blocks rate-limited actions by design. Integration tests exercise parallel calls against PostgreSQL; the in-memory adapter remains only for isolated unit tests.
