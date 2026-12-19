# WhatsApp Cloud API integration

## Current implementation

Each Business can connect multiple Meta WhatsApp Cloud API channels from **Settings → WhatsApp**. An OWNER or ADMIN submits a display name, Phone Number ID, WABA ID, and token. The server verifies the phone number and its membership in the selected WABA before saving. Credentials are encrypted before database writes, and API responses contain only safe channel metadata and a Boolean indicating that a token is stored.

The `MetaCloudApi` provider sends text through the configured Graph API version and selected Phone Number ID. It uses the channel's decrypted token only on the server, has an eight-second timeout, validates request/response payloads, and reports safe numeric error codes. It does not automatically retry ambiguous sends.

Incoming text is routed from webhook `metadata.phone_number_id` to a connected channel and its Business. Message IDs and webhook request fingerprints are unique. Statuses progress from `PENDING` to `SENT`, `DELIVERED`, or `READ`; failed statuses do not overwrite delivered/read messages. Human replies are available to authorized users; agents can only access assigned threads. Free-form replies require an inbound customer message within the last 24 hours.

## Environment

Configure server-only values in the environment:

- `WHATSAPP_CREDENTIAL_ENCRYPTION_KEY`: 32-byte key encoded as 64 hex characters.
- `META_APP_ID` and `META_APP_SECRET`: Meta app credentials. The app secret signs webhook payloads.
- `META_GRAPH_API_VERSION`: version segment, currently defaulted to `v27.0` in this repository.
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN`: random secret used by Meta's GET verification handshake.
- `APP_BASE_URL`: public HTTPS base URL used to show the callback address.

Then set the Meta callback URL to `https://<host>/api/webhook/whatsapp`, subscribe to WhatsApp messages, and connect each channel from workspace settings. Never put channel access tokens into shared deployment environment variables.

## Local and live checks

Automated tests mock Meta HTTP calls. A real connection requires a Meta developer app, an active phone number, WABA and Phone Number IDs, a token with the appropriate WhatsApp permissions, app secret, verify token, and a publicly reachable HTTPS callback. No live Meta message was sent as part of this implementation.

Meta Cloud API references: [WhatsApp Business Platform overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview) and [Meta WhatsApp Cloud API collection](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api).
