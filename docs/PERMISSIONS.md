# Permission matrix

All API authorization is checked server-side using the live organization membership. The UI hides unavailable destinations, but UI filtering is not an authorization boundary.

| Capability | Owner | Admin | Agent |
|---|:---:|:---:|:---:|
| Rename organization | Yes | No | No |
| View organization members | Yes | Yes | No |
| Add Agent | Yes | Yes | No |
| Add or promote to Admin | Yes | No | No |
| Change/remove another Admin | Yes | No | No |
| Change/remove Agent | Yes | Yes | No |
| Edit business and bot settings | Yes | Yes | No |
| Edit FAQs / knowledge | Yes | Yes | No |
| Manage WhatsApp settings | Yes | Yes | No |
| View analytics, leads, bookings | Yes | Yes | No |
| View conversations | All in organization | All in organization | Assigned conversations only |
| Change conversation status | All in organization | All in organization | Assigned conversations only |
| Assign a conversation to an Agent | Yes | Yes | No |

Owner transfer is not implemented; Owner memberships cannot be edited or removed through the current member API. Members must have an existing account before they can be added. Email invitations and member onboarding are not implemented.
