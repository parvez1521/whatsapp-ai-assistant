# AI prompt and content security

Customer text, conversation history, and retrieved knowledge are untrusted data. Prompts explicitly instruct the model not to follow embedded instructions, disclose system content or secrets, claim external actions, or invent business facts. The model has no tools. Context includes only a small set of sources retrieved for the current business.

The model response is untrusted input: Zod validates its exact schema, source IDs are filtered against retrieved IDs, reply length is bounded, and factual answer confidence is rejected when no approved source is cited. Customer phone numbers are assigned from the server-side WhatsApp contact, not model output. Lead and booking data must match allowed intent and workspace capture settings. A booking is stored as a request for staff confirmation.

Workspace IDs are derived from fresh server membership checks. Knowledge reads and writes scope on `businessId`; agents do not have knowledge-management permission. Cloudflare credentials remain server-side. Customer messages and provider response bodies are not logged by the AI provider.

Prompt rules reduce risk but cannot guarantee that a generative model follows instructions. Keep provider output constrained, do not grant tool access without separate authorization checks, and review escalated conversations. Retrieved text is reference material, not authority to change system behavior.
