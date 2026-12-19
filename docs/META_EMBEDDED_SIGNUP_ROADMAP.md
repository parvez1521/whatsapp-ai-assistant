# Meta Embedded Signup roadmap

Manual channel connection is implemented. Embedded Signup is not implemented and the UI must not imply otherwise.

## Preparation steps

1. Create a Meta developer app and configure the current WhatsApp Business Platform use case and required business integrations.
2. Complete business verification and Tech Provider onboarding for the company that will onboard customer businesses.
3. Configure the current Meta Embedded Signup / Facebook Login for Business flow and the required WhatsApp permissions. The likely permissions for managing customer WABAs and sending messages are `whatsapp_business_management` and `whatsapp_business_messaging`; verify exact requirements in the app dashboard before implementation.
4. Complete App Review and obtain Advanced Access for any permissions required for third-party customer assets. Access requirements may vary with the current Meta product configuration.
5. Register approved public HTTPS callback URLs and configure the Meta webhook verify token and app-secret signature validation.
6. Implement the authorization-code exchange server-side. Never put app secret or long-lived customer tokens in browser JavaScript or URLs persisted in logs.
7. Persist the returned WABA and phone-number IDs, subscribe the customer WABA to the app, register the phone number when required, and verify the final channel using Graph API before marking it connected.
8. Add state/CSRF validation, token expiry/revocation handling, tenant-bound credential encryption, disconnect/reconnect flows, and tests for every callback branch.

Meta product setup, permission names, app review requirements, and callback rules change. Confirm current instructions in Meta's [WhatsApp Business Platform overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview), the official [Cloud API collection](https://www.postman.com/meta/whatsapp-business-platform/documentation/wlk6lh4/whatsapp-cloud-api), and the app dashboard before coding the signup flow. Older solution-provider/App Review guides may be deprecated.

## Not available in this workspace

No Meta App ID, App Secret, business verification, Tech Provider approval, reviewed permissions, or public HTTPS callback was provided. No identifiers or tokens are fabricated here.
