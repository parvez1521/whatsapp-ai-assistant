import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url().optional(),
  WORKER_DATABASE_URL: z.string().url().optional(),
  WEBHOOK_INGRESS_DATABASE_URL: z.string().url().optional(),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  WORKER_DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(4),
  NEXTAUTH_URL: z.string().url().default("http://localhost:3000"),
  NEXTAUTH_SECRET: z.string().min(16).default("development-only-secret-change-me"),
  CLOUDFLARE_ACCOUNT_ID: z.string().optional().default(""),
  CLOUDFLARE_API_TOKEN: z.string().optional().default(""),
  CLOUDFLARE_AI_TEXT_MODEL: z.string().regex(/^@cf\/[a-z0-9-]+\/[a-z0-9.-]+$/i).default("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  CLOUDFLARE_AI_EMBEDDING_MODEL: z.string().optional().default(""),
  CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP: z.coerce.number().int().positive().default(1000),
  CLOUDFLARE_AI_ORG_DAILY_REQUEST_CAP: z.coerce.number().int().positive().default(50),
  CLOUDFLARE_AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60_000).default(15_000),
  AI_TEST_PROVIDER: z.enum(["", "deterministic"]).default(""),
  GEMINI_API_KEY: z.string().optional().default(""),
  GROQ_API_KEY: z.string().optional().default(""),
  OPENROUTER_API_KEY: z.string().optional().default(""),
  SAMBANOVA_API_KEY: z.string().optional().default(""),
  CEREBRAS_API_KEY: z.string().optional().default(""),
  NVIDIA_API_KEY: z.string().optional().default(""),
  AI_PROVIDER_ENCRYPTION_KEY: z.string().optional().default(""),
  META_TEST_PROVIDER: z.enum(["", "accepted-timeout"]).default(""),
  CLOUDFLARE_AI_USAGE_ADMIN_USER_IDS: z.string().optional().default(""),
  OPERATIONS_ADMIN_USER_IDS: z.string().optional().default(""),
  WHATSAPP_CREDENTIAL_ENCRYPTION_KEY: z.string().optional().default(""),
  META_APP_ID: z.string().optional().default(""),
  META_APP_SECRET: z.string().optional().default(""),
  META_GRAPH_API_VERSION: z.string().regex(/^v\d+\.\d+$/).default("v27.0"),
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: z.string().min(1).default("development-verify-token"),
  APP_BASE_URL: z.string().url().default("http://localhost:3000"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
  RATE_LIMIT_MAX_AUTH_ATTEMPTS: z.coerce.number().int().positive().default(10),
  RATE_LIMIT_MAX_WEBHOOK_EVENTS: z.coerce.number().int().positive().default(120),
  RATE_LIMIT_MAX_ORGANIZATION_ACTIONS: z.coerce.number().int().positive().default(120),
  SEED_OWNER_EMAIL: z.string().email().default("owner@example.com"),
  SEED_OWNER_PASSWORD: z.string().min(8).default("Passw0rd!"),
  // Beta access & usage guardrail placeholder defaults (pending owner pricing/limit decisions)
  BETA_INVITE_GATE_ENABLED: z.enum(["true", "false"]).default("false"),
  TENANT_MONTHLY_MESSAGE_LIMIT: z.coerce.number().int().positive().default(1000),
  TENANT_MONTHLY_AI_REPLY_LIMIT: z.coerce.number().int().positive().default(500),
  TENANT_MONTHLY_AUTOMATION_LIMIT: z.coerce.number().int().positive().default(500),
});

export const env = envSchema.superRefine((value, context) => {
  if (value.AI_TEST_PROVIDER && process.env.NODE_ENV === "production") {
    context.addIssue({ code: "custom", path: ["AI_TEST_PROVIDER"], message: "Test AI providers are disabled in production." });
  }
  if (value.META_TEST_PROVIDER && process.env.NODE_ENV === "production") {
    context.addIssue({ code: "custom", path: ["META_TEST_PROVIDER"], message: "Test Meta providers are disabled in production." });
  }
  if (process.env.WORKER_PROCESS === "true" && !value.WORKER_DATABASE_URL) {
    context.addIssue({ code: "custom", path: ["WORKER_DATABASE_URL"], message: "WORKER_DATABASE_URL is required for the worker process." });
  }
  if (process.env.WORKER_PROCESS !== "true" && !value.DATABASE_URL) {
    context.addIssue({ code: "custom", path: ["DATABASE_URL"], message: "DATABASE_URL is required for the web application." });
  }
}).parse({
  DATABASE_URL: process.env.DATABASE_URL,
  WORKER_DATABASE_URL: process.env.WORKER_DATABASE_URL,
  WEBHOOK_INGRESS_DATABASE_URL: process.env.WEBHOOK_INGRESS_DATABASE_URL,
  DATABASE_POOL_MAX: process.env.DATABASE_POOL_MAX,
  WORKER_DATABASE_POOL_MAX: process.env.WORKER_DATABASE_POOL_MAX,
  NEXTAUTH_URL: process.env.NEXTAUTH_URL,
  NEXTAUTH_SECRET: process.env.NEXTAUTH_SECRET,
  CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID,
  CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
  CLOUDFLARE_AI_TEXT_MODEL: process.env.CLOUDFLARE_AI_TEXT_MODEL,
  CLOUDFLARE_AI_EMBEDDING_MODEL: process.env.CLOUDFLARE_AI_EMBEDDING_MODEL,
  CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP: process.env.CLOUDFLARE_AI_GLOBAL_DAILY_REQUEST_CAP,
  CLOUDFLARE_AI_ORG_DAILY_REQUEST_CAP: process.env.CLOUDFLARE_AI_ORG_DAILY_REQUEST_CAP,
  CLOUDFLARE_AI_REQUEST_TIMEOUT_MS: process.env.CLOUDFLARE_AI_REQUEST_TIMEOUT_MS,
  AI_TEST_PROVIDER: process.env.AI_TEST_PROVIDER,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
  SAMBANOVA_API_KEY: process.env.SAMBANOVA_API_KEY,
  CEREBRAS_API_KEY: process.env.CEREBRAS_API_KEY,
  NVIDIA_API_KEY: process.env.NVIDIA_API_KEY,
  AI_PROVIDER_ENCRYPTION_KEY: process.env.AI_PROVIDER_ENCRYPTION_KEY,
  META_TEST_PROVIDER: process.env.META_TEST_PROVIDER,
  CLOUDFLARE_AI_USAGE_ADMIN_USER_IDS: process.env.CLOUDFLARE_AI_USAGE_ADMIN_USER_IDS,
  OPERATIONS_ADMIN_USER_IDS: process.env.OPERATIONS_ADMIN_USER_IDS,
  WHATSAPP_CREDENTIAL_ENCRYPTION_KEY: process.env.WHATSAPP_CREDENTIAL_ENCRYPTION_KEY,
  META_APP_ID: process.env.META_APP_ID,
  META_APP_SECRET: process.env.META_APP_SECRET,
  META_GRAPH_API_VERSION: process.env.META_GRAPH_API_VERSION,
  WHATSAPP_WEBHOOK_VERIFY_TOKEN: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN,
  APP_BASE_URL: process.env.APP_BASE_URL,
  LOG_LEVEL: process.env.LOG_LEVEL,
  RATE_LIMIT_WINDOW_MS: process.env.RATE_LIMIT_WINDOW_MS,
  RATE_LIMIT_MAX_AUTH_ATTEMPTS: process.env.RATE_LIMIT_MAX_AUTH_ATTEMPTS,
  RATE_LIMIT_MAX_WEBHOOK_EVENTS: process.env.RATE_LIMIT_MAX_WEBHOOK_EVENTS,
  RATE_LIMIT_MAX_ORGANIZATION_ACTIONS: process.env.RATE_LIMIT_MAX_ORGANIZATION_ACTIONS,
  SEED_OWNER_EMAIL: process.env.SEED_OWNER_EMAIL,
  SEED_OWNER_PASSWORD: process.env.SEED_OWNER_PASSWORD,
  BETA_INVITE_GATE_ENABLED: process.env.BETA_INVITE_GATE_ENABLED,
  TENANT_MONTHLY_MESSAGE_LIMIT: process.env.TENANT_MONTHLY_MESSAGE_LIMIT,
  TENANT_MONTHLY_AI_REPLY_LIMIT: process.env.TENANT_MONTHLY_AI_REPLY_LIMIT,
  TENANT_MONTHLY_AUTOMATION_LIMIT: process.env.TENANT_MONTHLY_AUTOMATION_LIMIT,
});
