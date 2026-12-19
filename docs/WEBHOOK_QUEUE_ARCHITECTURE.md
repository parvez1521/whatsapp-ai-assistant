# Durable webhook queue

The Meta POST route verifies the raw-body signature, applies a shared IP rate limit, bounds request size, validates and normalizes the payload, resolves a single channel when possible, encrypts the normalized payload with AES-256-GCM, and inserts a unique SHA-256 fingerprint row in PostgreSQL. It returns success only after the event commit. Duplicate fingerprints increment a counter and are acknowledged without a second event.

`workers/webhook-worker.ts` claims `PENDING`/due `FAILED` events using a transaction and `SELECT ... FOR UPDATE SKIP LOCKED`. Claims have bounded batches, leases, attempt counters, exponential backoff with jitter, and a five-attempt ceiling. An expired worker lease is safely retried; events exceeding the limit become `DEAD_LETTER`. Successful/ignored processing clears encrypted payload columns; failed jobs retain ciphertext until retry/dead-letter inspection or operator retry. Unknown phone IDs are processed as ignored events. Processing remains idempotent through the unique inbound Meta message ID and scoped upserts.

The queue payload contains normalized message data, encrypted at rest using a key derived for the queue-payload purpose from `WHATSAPP_CREDENTIAL_ENCRYPTION_KEY`; plaintext customer message data is not written into logs. Key rotation must preserve decryptability of pending payloads; do not rotate this master key without first draining/re-encrypting pending jobs.

Webhook events and outbound jobs currently use the shared application Prisma client. Since RLS/role separation is incomplete, a production worker must run only in a trusted private runtime with server credentials and network access to the database and Meta. Use a persistent process; do not rely on a serverless request remaining alive.
