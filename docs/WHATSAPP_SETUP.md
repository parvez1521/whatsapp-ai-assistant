# WhatsApp Cloud API setup

## Server configuration

Set these server-only environment values:

- `WHATSAPP_CREDENTIAL_ENCRYPTION_KEY`: generated local key in `.env`; production should use a backed-up secret-manager value of 64 hexadecimal characters.
- `META_APP_ID` and `META_APP_SECRET`: Meta developer app credentials.
- `META_GRAPH_API_VERSION`: configured Graph API version (default `v27.0`).
- `WHATSAPP_WEBHOOK_VERIFY_TOKEN`: a high-entropy webhook handshake secret.
- `APP_BASE_URL`: the public HTTPS origin where the app is hosted.

The ignored `.env` must not be committed. Store encryption-key backups separately from database backups. A lost key makes saved channel credentials unrecoverable.

## Connect a business number

1. Create a Meta developer app and configure WhatsApp Business Platform.
2. Obtain the customer's Phone Number ID, WABA ID, and a system-user access token with permissions for the selected number.
3. In workspace settings, connect the number. The app verifies the number and WABA membership before encrypting and saving its token.
4. Configure `https://<your-host>/api/webhook/whatsapp` as the callback and subscribe to message and status events.
5. Complete Meta's GET verification handshake. POST requests are rejected unless the HMAC signature verifies against the raw request bytes.
6. Test inbound text, outbound text, and delivery status with a non-production/test number before enabling automation.

Never use bulk or unsolicited messaging. Respect customer opt-in and Meta's current messaging policies. Human free-form replies require an inbound customer message within the preceding 24 hours.

Real Meta authorization and delivery have not been tested here. They require app ID/secret, access token, Phone Number ID, WABA ID, verify token, and a publicly reachable HTTPS callback. See [WhatsApp integration](./WHATSAPP_INTEGRATION.md) and [Embedded Signup roadmap](./META_EMBEDDED_SIGNUP_ROADMAP.md).
