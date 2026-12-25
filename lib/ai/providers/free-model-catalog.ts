/**
 * Free-model provider catalog (researched/verified 2026-12-23).
 * Quality-first priority: Gemini > Groq > Cloudflare > OpenRouter >
 * SambaNova > Cerebras > NVIDIA NIM. Mistral and GitHub Models are
 * intentionally excluded (no usable free API / retired).
 *
 * Cloudflare model order is benchmark-based (2026-12-23, 12 Hinglish
 * salon messages, real system prompt): llama-3.3-70b scored 36/36
 * (~2.3s avg), llama-3.1-8b-fast 32/36 (~1.0s), gpt-oss-120b 30/36
 * (~5.5s, reasoning tokens sometimes empty the reply) and
 * gemma-4-26b-a4b-it only 6/36 (~14.9s, reasoning eats the token
 * budget and returns empty content). So 70b is the Cloudflare
 * default and 8b-fast is its fast fallback.
 */

export type FreeModelInfo = {
  id: string;
  label: string;
  freeLimit: string;
  note?: string;
};

export type FreeProviderInfo = {
  id: string;
  label: string;
  /** OpenAI-compatible base URL. Null for Cloudflare (native API + account id). */
  baseUrl: string | null;
  /** Lower runs first. */
  priority: number;
  /** Env var that can supply a platform-level key (fallback when the org has none). */
  envKeyName: string | null;
  signupUrl: string;
  freeLimitSummary: string;
  warnings: string[];
  /** Provider stays out of the chain until explicitly enabled (trial/eval only). */
  defaultDisabled?: boolean;
  /** Key is managed by the server environment, not pasted per organization. */
  serverManagedKey?: boolean;
  models: FreeModelInfo[];
};

export const FREE_MODEL_CATALOG: FreeProviderInfo[] = [
  {
    id: "gemini",
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
    priority: 10,
    envKeyName: "GEMINI_API_KEY",
    signupUrl: "https://aistudio.google.com/apikey",
    freeLimitSummary: "500 requests/day (Flash-Lite), 20/day (Flash)",
    warnings: [
      "Free-tier Gemini requests may be used by Google to improve its models. Do not send sensitive customer data you are not comfortable sharing under Google's free-tier terms.",
    ],
    models: [
      { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", freeLimit: "500 requests/day", note: "Default: fast, high free quota." },
      { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", freeLimit: "20 requests/day", note: "Stronger model for complex conversations; tiny free quota, use sparingly." },
    ],
  },
  {
    id: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    priority: 20,
    envKeyName: "GROQ_API_KEY",
    signupUrl: "https://console.groq.com/keys",
    freeLimitSummary: "100 requests/day per model",
    warnings: [],
    models: [
      { id: "qwen/qwen3.8-27b", label: "Qwen3.8 27B (Groq)", freeLimit: "100 requests/day" },
      { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B (Groq)", freeLimit: "100 requests/day" },
    ],
  },
  {
    id: "cloudflare",
    label: "Cloudflare Workers AI",
    baseUrl: null,
    priority: 30,
    envKeyName: "CLOUDFLARE_API_TOKEN",
    signupUrl: "https://dash.cloudflare.com/?to=/:account/ai/workers-ai",
    freeLimitSummary: "10,000 neurons/day (shared across models)",
    warnings: [
      "Uses the server's existing Cloudflare account/token; no per-business key is needed. Llama 3.3 70B uses roughly 37 neurons per reply (~270 replies/day on the free allowance), the 8B model roughly 7 (~1,400/day).",
    ],
    serverManagedKey: true,
    models: [
      { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", label: "Llama 3.3 70B Fast", freeLimit: "10,000 neurons/day shared", note: "Benchmark winner 36/36 on Hinglish salon messages (~2.3s). Default." },
      { id: "@cf/meta/llama-3.1-8b-instruct-fast", label: "Llama 3.1 8B Fast", freeLimit: "10,000 neurons/day shared", note: "Fast fallback, benchmark 32/36 (~1.0s), ~5x fewer neurons." },
      { id: "@cf/openai/gpt-oss-120b", label: "GPT-OSS 120B (Cloudflare)", freeLimit: "10,000 neurons/day shared", note: "Benchmark 30/36 but slow (~5.5s); reasoning can empty the reply." },
      { id: "@cf/google/gemma-4-26b-a4b-it", label: "Gemma 4 26B (Cloudflare)", freeLimit: "10,000 neurons/day shared", note: "Benchmark 6/36: reasoning consumed the token budget, mostly empty replies. Not recommended." },
    ],
  },
  {
    id: "ollama",
    label: "Ollama (local, free)",
    // Local OpenAI-compatible endpoint. From Docker the host is
    // host.docker.internal; OLLAMA_BASE_URL can override at runtime.
    baseUrl: "http://host.docker.internal:11434/v1",
    priority: 35,
    envKeyName: "OLLAMA_API_KEY",
    signupUrl: "https://ollama.com/download",
    freeLimitSummary: "Unlimited local (your own PC/GPU), no API key needed",
    warnings: [
      "Runs on your own computer: replies stop when that computer or Ollama is off, and CPU-only replies can be slow. Customer messages stay on your machine. Any non-empty key value works (Ollama ignores it).",
    ],
    // Only enters the chain when explicitly enabled in Settings.
    defaultDisabled: true,
    models: [
      { id: "qwen3.5:9b", label: "Qwen3.5 9B (Ollama local)", freeLimit: "Unlimited local" },
      { id: "qwen3.5:4b-q4_K_M", label: "Qwen3.5 4B (Ollama local, fast)", freeLimit: "Unlimited local" },
      { id: "mimo-v2.6:9b-q4_K_M", label: "MiMo v2.6 9B (Ollama local)", freeLimit: "Unlimited local" },
      { id: "qwen3.5:2b", label: "Qwen3.5 2B (Ollama local, fastest)", freeLimit: "Unlimited local" },
    ],
  },  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    priority: 40,
    envKeyName: "OPENROUTER_API_KEY",
    signupUrl: "https://openrouter.ai/keys",
    freeLimitSummary: "50 requests/day on free models",
    warnings: ["Free models on OpenRouter can be rate-limited or rotated; treat as overflow capacity."],
    models: [
      { id: "google/gemma-4-31b-it:free", label: "Gemma 4 31B (OpenRouter free)", freeLimit: "50 requests/day" },
      { id: "z-ai/glm-5.3:free", label: "GLM 5.3 (OpenRouter free)", freeLimit: "50 requests/day" },
    ],
  },
  {
    id: "sambanova",
    label: "SambaNova",
    baseUrl: "https://api.sambanova.ai/v1",
    priority: 50,
    envKeyName: "SAMBANOVA_API_KEY",
    signupUrl: "https://cloud.sambanova.ai/apis",
    freeLimitSummary: "20 requests/day per model",
    warnings: [],
    models: [
      { id: "gemma-4-31B-it", label: "Gemma 4 31B (SambaNova)", freeLimit: "20 requests/day" },
      { id: "gpt-oss-120b", label: "GPT-OSS 120B (SambaNova)", freeLimit: "20 requests/day" },
    ],
  },
  {
    id: "cerebras",
    label: "Cerebras",
    baseUrl: "https://api.cerebras.ai/v1",
    priority: 60,
    envKeyName: "CEREBRAS_API_KEY",
    signupUrl: "https://cloud.cerebras.ai/",
    freeLimitSummary: "Trial access only",
    warnings: ["Cerebras access is trial-only, not a permanent free tier. Expect it to stop working when the trial ends."],
    models: [
      { id: "gpt-oss-120b", label: "GPT-OSS 120B (Cerebras)", freeLimit: "Trial only" },
      { id: "qwen-3.8-27b", label: "Qwen 3.8 27B (Cerebras)", freeLimit: "Trial only" },
    ],
  },
  {
    id: "nvidia",
    label: "NVIDIA NIM",
    baseUrl: "https://integrate.api.nvidia.com/v1",
    priority: 70,
    envKeyName: "NVIDIA_API_KEY",
    signupUrl: "https://build.nvidia.com/",
    freeLimitSummary: "Trial/evaluation credits only",
    warnings: [
      "NVIDIA NIM is trial/evaluation only, not a production free tier. Disabled by default; enable only for testing.",
    ],
    defaultDisabled: true,
    models: [
      { id: "z-ai/glm-5.3-flash", label: "GLM 5.3 Flash (NVIDIA NIM)", freeLimit: "Trial/eval only" },
    ],
  },
];

export const EXCLUDED_PROVIDERS_NOTE =
  "Mistral and GitHub Models are not listed: neither offers a usable free API for this app (GitHub Models was retired).";

export function getFreeProvider(providerId: string): FreeProviderInfo | undefined {
  return FREE_MODEL_CATALOG.find((provider) => provider.id === providerId);
}

export function isCatalogModel(providerId: string, modelId: string): boolean {
  return Boolean(getFreeProvider(providerId)?.models.some((model) => model.id === modelId));
}

export function defaultModelFor(providerId: string): string | null {
  return getFreeProvider(providerId)?.models[0]?.id ?? null;
}
