import { z } from "zod";

import { env } from "@/lib/env";

const textMessageSchema = z.object({
  phoneNumberId: z.string().min(1).max(80),
  recipientPhone: z.string().regex(/^\+?\d{6,20}$/),
  text: z.string().trim().min(1).max(4096),
});

const phoneNumberSchema = z.object({
  id: z.string(),
  display_phone_number: z.string().optional(),
  verified_name: z.string().optional(),
});

const phoneListSchema = z.object({ data: z.array(phoneNumberSchema) });

type MetaFailure = { ok: false; errorCode: string; ambiguous: boolean; retryable?: boolean };
type MetaSuccess<T> = { ok: true; data: T };

export type MetaSendResult =
  | { ok: true; messageId: string; errorCode: null; ambiguous: false }
  | MetaFailure & { messageId: null };

export type MetaPhoneNumber = {
  id: string;
  displayPhoneNumber?: string;
  verifiedName?: string;
};

const metaMessageResponseSchema = z.object({ messages: z.array(z.object({ id: z.string().min(1) })).min(1) });

function safeErrorCode(body: unknown, status: number) {
  if (body && typeof body === "object" && "error" in body) {
    const error = (body as { error?: { code?: unknown; error_subcode?: unknown } }).error;
    if (error && typeof error.code === "number") {
      return `meta_${error.code}${typeof error.error_subcode === "number" ? `_${error.error_subcode}` : ""}`;
    }
  }
  return `meta_http_${status}`;
}

export class MetaCloudApi {
  constructor(
    private readonly fetcher: typeof fetch = fetch,
    private readonly apiVersion = env.META_GRAPH_API_VERSION,
    private readonly timeoutMs = 8_000,
  ) {}

  private endpoint(path: string, query?: URLSearchParams) {
    const url = new URL(`https://graph.facebook.com/${this.apiVersion}/${path.replace(/^\/+/, "")}`);
    if (query) url.search = query.toString();
    return url;
  }

  private async request<T>(
    path: string,
    accessToken: string,
    options: { method?: "GET" | "POST"; body?: unknown; query?: URLSearchParams } = {},
    schema: z.ZodType<T>,
  ): Promise<MetaSuccess<T> | MetaFailure> {
    // Browser QA can simulate Meta accepting a request and losing the response without any network call.
    if (env.META_TEST_PROVIDER === "accepted-timeout" && options.method === "POST" && path.endsWith("/messages")) {
      return { ok: false, errorCode: "meta_mock_accepted_then_timeout", ambiguous: true, retryable: false };
    }
    try {
      const response = await this.fetcher(this.endpoint(path, options.query), {
        method: options.method ?? "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          ...(options.body ? { "Content-Type": "application/json" } : {}),
        },
        ...(options.body ? { body: JSON.stringify(options.body) } : {}),
        signal: AbortSignal.timeout(this.timeoutMs),
        cache: "no-store",
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        return {
          ok: false,
          errorCode: safeErrorCode(payload, response.status),
          ambiguous: response.status >= 500,
          retryable: response.status === 429,
        };
      }
      const parsed = schema.safeParse(payload);
      if (!parsed.success) return { ok: false, errorCode: "meta_invalid_response", ambiguous: false };
      return { ok: true, data: parsed.data };
    } catch (error) {
      return {
        ok: false,
        errorCode: error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")
          ? "meta_timeout"
          : "meta_network_error",
        ambiguous: true,
        retryable: false,
      };
    }
  }

  async getPhoneNumber(phoneNumberId: string, accessToken: string) {
    const query = new URLSearchParams({ fields: "id,display_phone_number,verified_name" });
    const result = await this.request(`/${encodeURIComponent(phoneNumberId)}`, accessToken, { query }, phoneNumberSchema);
    return result.ok ? { ok: true as const, phoneNumber: this.mapPhone(result.data) } : result;
  }

  async listWabaPhoneNumbers(wabaId: string, accessToken: string) {
    const query = new URLSearchParams({ fields: "id,display_phone_number,verified_name", limit: "100" });
    const result = await this.request(
      `/${encodeURIComponent(wabaId)}/phone_numbers`,
      accessToken,
      { query },
      phoneListSchema,
    );
    return result.ok ? { ok: true as const, phoneNumbers: result.data.data.map((item) => this.mapPhone(item)) } : result;
  }

  async verifyChannel({ phoneNumberId, wabaId, accessToken }: { phoneNumberId: string; wabaId: string; accessToken: string }) {
    const [phone, account] = await Promise.all([
      this.getPhoneNumber(phoneNumberId, accessToken),
      this.listWabaPhoneNumbers(wabaId, accessToken),
    ]);
    if (!phone.ok) return phone;
    if (!account.ok) return account;
    if (phone.phoneNumber.id !== phoneNumberId || !account.phoneNumbers.some((item) => item.id === phoneNumberId)) {
      return { ok: false as const, errorCode: "phone_number_not_in_expected_waba", ambiguous: false };
    }
    const accountRecord = account.phoneNumbers.find((item) => item.id === phoneNumberId);
    if (!accountRecord) return { ok: false as const, errorCode: "phone_number_not_in_expected_waba", ambiguous: false };
    return { ok: true as const, phoneNumber: phone.phoneNumber };
  }

  async sendTextMessage(input: { phoneNumberId: string; recipientPhone: string; text: string }, accessToken: string): Promise<MetaSendResult> {
    const parsed = textMessageSchema.safeParse(input);
    if (!parsed.success) return { ok: false, messageId: null, errorCode: "invalid_message", ambiguous: false, retryable: false };
    const { phoneNumberId, recipientPhone, text } = parsed.data;
    const result = await this.request(
      `/${encodeURIComponent(phoneNumberId)}/messages`,
      accessToken,
      {
        method: "POST",
        body: {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: recipientPhone.replace(/^\+/, ""),
          type: "text",
          text: { preview_url: false, body: text },
        },
      },
      metaMessageResponseSchema,
    );
    if (!result.ok) return { ...result, messageId: null };
    return { ok: true, messageId: result.data.messages[0].id, errorCode: null, ambiguous: false };
  }

  async sendTemplateMessage(
    input: {
      phoneNumberId: string;
      recipientPhone: string;
      templateName: string;
      languageCode: string;
      components: unknown[];
    },
    accessToken: string,
  ): Promise<MetaSendResult> {
    if (!input.phoneNumberId || !input.recipientPhone || !input.templateName || !input.languageCode) {
      return { ok: false, messageId: null, errorCode: "invalid_template_message", ambiguous: false, retryable: false };
    }
    const result = await this.request(
      `/${encodeURIComponent(input.phoneNumberId)}/messages`,
      accessToken,
      {
        method: "POST",
        body: {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: input.recipientPhone.replace(/^\+/, ""),
          type: "template",
          template: {
            name: input.templateName,
            language: { code: input.languageCode },
            components: input.components,
          },
        },
      },
      metaMessageResponseSchema,
    );
    if (!result.ok) return { ...result, messageId: null };
    return { ok: true, messageId: result.data.messages[0].id, errorCode: null, ambiguous: false };
  }

  private mapPhone(phone: z.infer<typeof phoneNumberSchema>): MetaPhoneNumber {
    return {
      id: phone.id,
      displayPhoneNumber: phone.display_phone_number,
      verifiedName: phone.verified_name,
    };
  }
}

export const metaCloudApi = new MetaCloudApi();
