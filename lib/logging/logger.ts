import pino, { type DestinationStream, type LoggerOptions } from "pino";

import { env } from "@/lib/env";

export const REDACTED_LOG_PATHS = [
  "headers.authorization",
  "*.headers.authorization",
  "headers.cookie",
  "*.headers.cookie",
  'headers["x-hub-signature-256"]',
  '*.headers["x-hub-signature-256"]',
  "authorization",
  "*.authorization",
  "whatsappAccessToken",
  "*.whatsappAccessToken",
  "accessToken",
  "*.accessToken",
  "openAiApiKey",
  "*.openAiApiKey",
  "apiKey",
  "*.apiKey",
  "token",
  "*.token",
  "password",
  "*.password",
  "passwordHash",
  "*.passwordHash",
  "secret",
  "*.secret",
  "encryptionKey",
  "*.encryptionKey",
  "verifyToken",
  "*.verifyToken",
  "databaseUrl",
  "*.databaseUrl",
  "customerPhone",
  "*.customerPhone",
  "customerName",
  "*.customerName",
  "email",
  "*.email",
  "phone",
  "*.phone",
  "content",
  "*.content",
  "payload",
  "*.payload",
  "error",
  "*.error",
];

export function buildLoggerOptions(): LoggerOptions {
  return {
    level: env.LOG_LEVEL,
    redact: {
      paths: REDACTED_LOG_PATHS,
      censor: "[REDACTED]",
    },
  };
}

export function createLogger(stream?: DestinationStream) {
  const base = buildLoggerOptions();
  if (stream) return pino(base, stream);
  return pino({
    ...base,
    transport:
      process.env.NODE_ENV === "development"
        ? {
            target: "pino-pretty",
            options: {
              colorize: true,
              ignore: "pid,hostname",
              translateTime: "SYS:standard",
            },
          }
        : undefined,
  });
}

export const logger = createLogger();
