import { describe, expect, it, vi } from "vitest";

import { MetaCloudApi } from "@/lib/whatsapp/providers/meta-cloud-api";

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

describe("Meta Cloud API provider", () => {
  it("sends text using the selected phone ID and bearer token without putting credentials in the URL", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({ messages: [{ id: "wamid.outgoing" }] }));
    const api = new MetaCloudApi(fetcher, "v27.0");

    const result = await api.sendTextMessage({ phoneNumberId: "123456789", recipientPhone: "+15551234567", text: "Hello" }, "secret-token");

    expect(result).toMatchObject({ ok: true, messageId: "wamid.outgoing" });
    const [url, init] = fetcher.mock.calls[0];
    expect(String(url)).toBe("https://graph.facebook.com/v27.0/123456789/messages");
    expect((init?.headers as Record<string, string>).Authorization).toBe("Bearer secret-token");
    expect(JSON.parse(String(init?.body))).toMatchObject({ to: "15551234567", type: "text", text: { body: "Hello" } });
  });

  it("verifies both the expected phone ID and its WABA membership", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ id: "12345", display_phone_number: "+1 555", verified_name: "Shop" }))
      .mockResolvedValueOnce(response({ data: [{ id: "12345" }] }));
    const api = new MetaCloudApi(fetcher, "v27.0");

    await expect(api.verifyChannel({ phoneNumberId: "12345", wabaId: "67890", accessToken: "token" }))
      .resolves.toMatchObject({ ok: true, phoneNumber: { id: "12345", verifiedName: "Shop" } });
    expect(String(fetcher.mock.calls[0][0])).toContain("/v27.0/12345?");
    expect(String(fetcher.mock.calls[1][0])).toContain("/v27.0/67890/phone_numbers?");
  });

  it("rejects a phone number that is not a member of the selected WABA", async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ id: "12345" }))
      .mockResolvedValueOnce(response({ data: [{ id: "99999" }] }));
    const api = new MetaCloudApi(fetcher, "v27.0");
    await expect(api.verifyChannel({ phoneNumberId: "12345", wabaId: "67890", accessToken: "token" }))
      .resolves.toMatchObject({ ok: false, errorCode: "phone_number_not_in_expected_waba" });
  });

  it("returns safe provider errors and marks server failures as ambiguous", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({ error: { message: "token secret-token", code: 190 } }, 401));
    const api = new MetaCloudApi(fetcher, "v27.0");
    await expect(api.sendTextMessage({ phoneNumberId: "12345", recipientPhone: "15551234567", text: "Hi" }, "secret-token"))
      .resolves.toMatchObject({ ok: false, errorCode: "meta_190", ambiguous: false });

    fetcher.mockResolvedValueOnce(response({ error: { message: "internal" } }, 503));
    await expect(api.sendTextMessage({ phoneNumberId: "12345", recipientPhone: "15551234567", text: "Hi" }, "secret-token"))
      .resolves.toMatchObject({ ok: false, errorCode: "meta_http_503", ambiguous: true });
  });

  it("keeps network errors ambiguous and validates outbound text", async () => {
    const fetcher = vi.fn<typeof fetch>().mockRejectedValue(new DOMException("Timed out", "TimeoutError"));
    const api = new MetaCloudApi(fetcher, "v27.0");
    await expect(api.sendTextMessage({ phoneNumberId: "12345", recipientPhone: "15551234567", text: "Hi" }, "token"))
      .resolves.toMatchObject({ ok: false, errorCode: "meta_timeout", ambiguous: true });
    await expect(api.sendTextMessage({ phoneNumberId: "12345", recipientPhone: "invalid", text: "Hi" }, "token"))
      .resolves.toMatchObject({ ok: false, errorCode: "invalid_message", ambiguous: false });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
