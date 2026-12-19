import { Writable } from "node:stream";
import { afterAll, describe, expect, it } from "vitest";

import { GET as healthGet } from "@/app/api/health/route";
import { getRequestId } from "@/lib/http/request";
import { jsonError } from "@/lib/http/response";
import { createLogger } from "@/lib/logging/logger";
import { checkRateLimit } from "@/lib/rate-limit";
import nextConfig, { SECURITY_HEADERS } from "@/next.config";
import { fixturePrisma } from "@/tests/rls-test-helpers";

const workerId = `health-test-worker-${Date.now()}`;

describe("Phase 7.3 production readiness hardening", () => {
  afterAll(async () => {
    const admin = fixturePrisma();
    await admin.workerHeartbeat.deleteMany({ where: { workerId } });
  });

  it("reports database and worker heartbeat readiness on GET /api/health with request IDs", async () => {
    const admin = fixturePrisma();
    await admin.workerHeartbeat.deleteMany({ where: { workerId } });

    const reqId = "req-health-check-001";
    const baseResponse = await healthGet(
      new Request("http://127.0.0.1:3000/api/health", {
        headers: { "x-request-id": reqId },
      }),
    );
    expect(baseResponse.status).toBe(200);
    expect(baseResponse.headers.get("x-request-id")).toBe(reqId);
    const baseBody = await baseResponse.json();
    expect(baseBody.database).toBe("ok");
    expect(baseBody.requestId).toBe(reqId);

    const now = new Date();
    await admin.workerHeartbeat.upsert({
      where: { workerId },
      update: { status: "RUNNING", lastSeenAt: now, lastSuccessAt: now },
      create: { workerId, status: "RUNNING", startedAt: now, lastSeenAt: now, lastSuccessAt: now },
    });

    const readyResponse = await healthGet(new Request("http://127.0.0.1:3000/api/health?requireWorker=true"));
    expect(readyResponse.status).toBe(200);
    expect(readyResponse.headers.get("x-request-id")).toBeTruthy();
    const readyBody = await readyResponse.json();
    expect(readyBody.status).toBe("ok");
    expect(readyBody.database).toBe("ok");
    expect(readyBody.worker.status).toBe("ok");
    expect(readyBody.worker.activeWorkers).toBeGreaterThanOrEqual(1);

    await admin.workerHeartbeat.update({
      where: { workerId },
      data: { lastSeenAt: new Date(Date.now() - 10 * 60_000) },
    });

    const staleResponse = await healthGet(new Request("http://127.0.0.1:3000/api/health?requireWorker=true"));
    expect(staleResponse.status).toBe(503);
    const staleBody = await staleResponse.json();
    expect(staleBody.database).toBe("ok");
    expect(staleBody.worker.activeWorkers).toBe(0);
    expect(staleBody.requestId).toBeTruthy();
  });

  it("enforces PostgreSQL-backed rate limits cleanly", async () => {
    const key = `phase73-ratelimit:${Date.now()}`;
    const first = await checkRateLimit({ key, max: 2, windowMs: 60_000 });
    const second = await checkRateLimit({ key, max: 2, windowMs: 60_000 });
    const third = await checkRateLimit({ key, max: 2, windowMs: 60_000 });

    expect(first.success).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.success).toBe(true);
    expect(second.remaining).toBe(0);
    expect(third.success).toBe(false);
    expect(third.remaining).toBe(0);
  });

  it("configures security headers and omits X-Powered-By in next.config.ts", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    const rules = await nextConfig.headers?.();
    expect(rules).toBeDefined();
    expect(rules?.[0]?.source).toBe("/(.*)");
    const headerMap = new Map(rules?.[0]?.headers.map((h) => [h.key, h.value]));
    for (const expected of SECURITY_HEADERS) {
      expect(headerMap.get(expected.key)).toBe(expected.value);
    }
  });

  it("redacts secrets and PII in structured logs and attaches requestId on errors", async () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk, _encoding, callback) {
        lines.push(chunk.toString("utf8"));
        callback();
      },
    });
    const testLogger = createLogger(stream);
    testLogger.info(
      {
        token: "secret-top-token",
        accessToken: "secret-access-token",
        password: "secret-password",
        apiKey: "secret-api-key",
        secret: "secret-nextauth",
        databaseUrl: "postgresql://user:pass@host/db",
        headers: {
          authorization: "Bearer top-secret",
          cookie: "session=abc",
          "x-hub-signature-256": "sha256=deadbeef",
        },
        nested: {
          whatsappAccessToken: "wa-token-123",
          customerPhone: "+15551234567",
          email: "owner@example.com",
        },
      },
      "redaction test",
    );

    const output = lines.join("");
    expect(output).not.toContain("secret-top-token");
    expect(output).not.toContain("secret-access-token");
    expect(output).not.toContain("secret-password");
    expect(output).not.toContain("secret-api-key");
    expect(output).not.toContain("secret-nextauth");
    expect(output).not.toContain("postgresql://user:pass@host/db");
    expect(output).not.toContain("Bearer top-secret");
    expect(output).not.toContain("session=abc");
    expect(output).not.toContain("sha256=deadbeef");
    expect(output).not.toContain("wa-token-123");
    expect(output).not.toContain("+15551234567");
    expect(output).not.toContain("owner@example.com");
    expect(output).toContain("[REDACTED]");

    const fallbackId = getRequestId(new Request("http://127.0.0.1:3000/api/health"));
    expect(fallbackId).toMatch(/^[0-9a-f-]{36}$/);
    const errRes = jsonError("Invalid request.", 400, { code: "BAD_INPUT" }, "req-err-1");
    expect(errRes.status).toBe(400);
    expect(errRes.headers.get("x-request-id")).toBe("req-err-1");
    expect(await errRes.json()).toEqual({
      error: "Invalid request.",
      requestId: "req-err-1",
      code: "BAD_INPUT",
    });
  });
});
