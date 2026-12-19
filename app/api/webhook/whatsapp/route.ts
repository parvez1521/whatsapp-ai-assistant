import { env } from "@/lib/env";
import { getRequestId, getRequestIp } from "@/lib/http/request";
import { jsonError, jsonOk } from "@/lib/http/response";
import { logger } from "@/lib/logging/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import { persistWebhookEvent } from "@/lib/queue/webhook-queue";
import { normalizeWhatsAppMessages, verifyWhatsAppSignature } from "@/lib/whatsapp/webhook";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  const ip = getRequestIp(request);
  const rateLimit = await checkRateLimit({
    key: `webhook-verify:${ip}`,
    max: env.RATE_LIMIT_MAX_WEBHOOK_EVENTS,
    windowMs: env.RATE_LIMIT_WINDOW_MS,
  });
  if (!rateLimit.success) return jsonError("Too many webhook verification requests.", 429, undefined, requestId);

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("hub.mode");
  const verifyToken = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode !== "subscribe" || verifyToken !== env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || !challenge) {
    return jsonError("Webhook verification failed.", 403, undefined, requestId);
  }

  return new Response(challenge, { status: 200, headers: { "x-request-id": requestId } });
}

async function readLimitedBody(request: Request, maxBytes: number) {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (declaredLength > maxBytes) throw new Error("body_too_large");
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { await reader.cancel(); throw new Error("body_too_large"); }
    chunks.push(value);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return body;
}

export async function POST(request: Request) {
  const ip = getRequestIp(request);
  const rateLimit = await checkRateLimit({
    key: `webhook:${ip}`,
    max: env.RATE_LIMIT_MAX_WEBHOOK_EVENTS,
    windowMs: env.RATE_LIMIT_WINDOW_MS,
  });
  if (!rateLimit.success) return jsonError("Too many webhook requests.", 429);

  let rawBody: Uint8Array;
  try { rawBody = await readLimitedBody(request, 1024 * 1024); }
  catch { return jsonError("Webhook request is too large.", 413); }
  const signature = request.headers.get("x-hub-signature-256");
  if (!verifyWhatsAppSignature(rawBody, signature)) return jsonError("Invalid webhook signature.", 401);

  let normalized: ReturnType<typeof normalizeWhatsAppMessages>;
  try {
    normalized = normalizeWhatsAppMessages(JSON.parse(Buffer.from(rawBody).toString("utf8")));
  } catch (error) {
    logger.warn({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Rejected a signed WhatsApp webhook with an invalid payload.");
    return jsonError("Webhook payload could not be processed.", 400);
  }

  try {
    const result = await persistWebhookEvent({ rawBody, payload: normalized });
    return jsonOk({ received: true, duplicate: result.duplicate });
  } catch (error) {
    logger.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Failed to persist WhatsApp webhook for durable processing.");
    return jsonError("Webhook could not be durably queued. Meta may retry the delivery.", 503);
  }
}
