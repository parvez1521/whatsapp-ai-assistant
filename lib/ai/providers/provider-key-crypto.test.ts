import { describe, expect, it } from "vitest";

import {
  ProviderKeyCryptoError,
  decryptProviderApiKey,
  encryptProviderApiKey,
} from "@/lib/ai/providers/provider-key-crypto";

const key = "a".repeat(64);

describe("provider key encryption", () => {
  it("round-trips and never stores the plaintext", () => {
    const encrypted = encryptProviderApiKey({
      apiKey: "sk-test-secret-value",
      organizationId: "org-1",
      provider: "gemini",
      key,
    });
    expect(encrypted.encryptedApiKey).not.toContain("sk-test");
    expect(encrypted.encryptionKeyVersion).toBe(1);
    expect(
      decryptProviderApiKey({ credential: encrypted, organizationId: "org-1", provider: "gemini", key }),
    ).toBe("sk-test-secret-value");
  });

  it("fails for another organization or provider (AAD context)", () => {
    const encrypted = encryptProviderApiKey({ apiKey: "sk-test", organizationId: "org-1", provider: "gemini", key });
    expect(() =>
      decryptProviderApiKey({ credential: encrypted, organizationId: "org-2", provider: "gemini", key }),
    ).toThrow(ProviderKeyCryptoError);
    expect(() =>
      decryptProviderApiKey({ credential: encrypted, organizationId: "org-1", provider: "groq", key }),
    ).toThrow(ProviderKeyCryptoError);
  });

  it("rejects blank keys and missing stored fields", () => {
    expect(() => encryptProviderApiKey({ apiKey: "  ", organizationId: "org-1", provider: "gemini", key })).toThrow(
      ProviderKeyCryptoError,
    );
    expect(() =>
      decryptProviderApiKey({
        credential: { encryptedApiKey: null, encryptionIv: null, encryptionAuthTag: null, encryptionKeyVersion: null },
        organizationId: "org-1",
        provider: "gemini",
        key,
      }),
    ).toThrow(ProviderKeyCryptoError);
  });
});
