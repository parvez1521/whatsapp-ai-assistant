# WhatsApp template integration

## Current state

The Cloud API channel integration and encrypted per-channel credentials support free-form text through the existing transactional outbox. There is no template catalog, template status synchronization, template-component parameter validation, or template outbox payload/node.

No verified live tenant template inventory or customer opt-in evidence is available in this environment. The application must therefore treat template state as unavailable and must not show fixtures as approved or send them.

Meta's [template fundamentals](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/overview) require `APPROVED` status to send a template; templates are the permitted message type outside the customer service window. A future implementation must query status from the tenant's WABA and route the verified payload through the existing outbox, with opt-in/window checks. Live verification is pending real credentials and provider data.
