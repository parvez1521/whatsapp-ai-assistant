import { describe, expect, it } from "vitest";

import { buildProviderChain, type OrgProviderSetting } from "@/lib/ai/providers/provider-chain";

const cfEnv = { envKeys: {}, cloudflareConfigured: true, cloudflareModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast" };

function setting(partial: Partial<OrgProviderSetting> & Pick<OrgProviderSetting, "provider" | "model">): OrgProviderSetting {
  return { enabled: true, priority: 100, apiKey: "org-key", hasStoredKey: true, ...partial };
}

describe("buildProviderChain", () => {
  it("orders org settings by priority and keeps Cloudflare at its slot", () => {
    const chain = buildProviderChain(
      [
        setting({ provider: "groq", model: "openai/gpt-oss-120b", priority: 20 }),
        setting({ provider: "gemini", model: "gemini-3.5-flash-lite", priority: 10 }),
      ],
      cfEnv,
    );
    expect(chain.map((entry) => entry.provider)).toEqual(["gemini", "groq", "cloudflare"]);
    expect(chain[2]).toMatchObject({ model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", source: "cloudflare-env" });
  });

  it("uses env keys for unconfigured providers with catalog defaults", () => {
    const chain = buildProviderChain([], {
      ...cfEnv,
      envKeys: { GEMINI_API_KEY: "g", OPENROUTER_API_KEY: "o", NVIDIA_API_KEY: "n" },
    });
    // NVIDIA is trial/eval and default-disabled: env key alone does not enable it.
    expect(chain.map((entry) => entry.provider)).toEqual(["gemini", "cloudflare", "openrouter"]);
    expect(chain[0]).toMatchObject({ model: "gemini-3.5-flash-lite", source: "environment" });
  });

  it("does not re-add a provider the org disabled, even with an env key", () => {
    const chain = buildProviderChain(
      [setting({ provider: "gemini", model: "gemini-3.5-flash-lite", enabled: false, priority: 10 })],
      { ...cfEnv, envKeys: { GEMINI_API_KEY: "g" } },
    );
    expect(chain.map((entry) => entry.provider)).toEqual(["cloudflare"]);
  });

  it("lets an org row change Cloudflare model/priority or disable it", () => {
    const custom = buildProviderChain(
      [setting({ provider: "cloudflare", model: "@cf/meta/llama-3.1-8b-instruct-fast", priority: 5, apiKey: null, hasStoredKey: false })],
      cfEnv,
    );
    expect(custom).toEqual([
      { provider: "cloudflare", model: "@cf/meta/llama-3.1-8b-instruct-fast", priority: 5, apiKey: null, source: "organization" },
    ]);
    const disabled = buildProviderChain(
      [setting({ provider: "cloudflare", model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", enabled: false, apiKey: null, hasStoredKey: false })],
      cfEnv,
    );
    expect(disabled).toEqual([]);
  });

  it("skips enabled rows without any key and dedupes provider+model", () => {
    const chain = buildProviderChain(
      [
        setting({ provider: "groq", model: "qwen/qwen3.8-27b", apiKey: null, hasStoredKey: false, priority: 20 }),
        setting({ provider: "gemini", model: "gemini-3.5-flash-lite", priority: 10 }),
        setting({ provider: "gemini", model: "gemini-3.5-flash-lite", priority: 11 }),
      ],
      { envKeys: {}, cloudflareConfigured: false, cloudflareModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast" },
    );
    expect(chain.map((entry) => `${entry.provider}:${entry.model}`)).toEqual(["gemini:gemini-3.5-flash-lite"]);
  });

  it("includes NVIDIA only when an org row explicitly enables it", () => {
    const chain = buildProviderChain(
      [setting({ provider: "nvidia", model: "z-ai/glm-5.3-flash", priority: 70 })],
      cfEnv,
    );
    expect(chain.map((entry) => entry.provider)).toEqual(["cloudflare", "nvidia"]);
  });
});
