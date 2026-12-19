import { describe, expect, it } from "vitest";
import { configureTestDatabaseEnvironment, validateTestDatabaseEnvironment } from "./test-database-safety.mjs";

const target = "whatsapp_ai_receptionist";
const url = (user: string, password: string, port = "55439", database = target) =>
  `postgresql://${user}:${password}@127.0.0.1:${port}/${database}`;

function safeEnvironment(): Record<string, string | undefined> {
  return {
    TEST_DATABASE_URL: url("whatsapp_ai_runtime", "secret"),
    RUNTIME_TEST_DATABASE_URL: url("whatsapp_ai_runtime", "secret"),
    WORKER_TEST_DATABASE_URL: url("whatsapp_ai_worker", "secret"),
    MIGRATION_TEST_DATABASE_URL: url("whatsapp_ai_migrator", "secret"),
    INGRESS_TEST_DATABASE_URL: url("whatsapp_ai_ingress", "secret"),
    DATABASE_URL: "postgresql://unsafe:unsafe@localhost:5432/production",
  };
}

describe("test database safety guard", () => {
  it("fails closed when the explicit test URL is missing", () => {
    const env = safeEnvironment();
    delete env.TEST_DATABASE_URL;
    expect(() => validateTestDatabaseEnvironment(env)).toThrow(/TEST_DATABASE_URL is required/);
  });

  it("rejects localhost:5432 even when it is supplied as the test URL", () => {
    const env = safeEnvironment();
    env.TEST_DATABASE_URL = "postgresql://whatsapp_ai_runtime:secret@localhost:5432/whatsapp_ai_receptionist";
    expect(() => validateTestDatabaseEnvironment(env)).toThrow(/approved isolated test database/);
  });

  it("rejects a privileged primary test URL instead of the restricted runtime role", () => {
    const env = safeEnvironment();
    env.TEST_DATABASE_URL = url("whatsapp_ai_migrator", "secret");
    expect(() => validateTestDatabaseEnvironment(env)).toThrow(/must use its restricted test role/);
  });

  it("rejects a role URL that targets a different database", () => {
    const env = safeEnvironment();
    env.WORKER_TEST_DATABASE_URL = url("whatsapp_ai_worker", "secret", "5432", "production");
    expect(() => validateTestDatabaseEnvironment(env)).toThrow(/WORKER_TEST_DATABASE_URL does not match/);
  });

  it("requires every restricted role URL", () => {
    const env = safeEnvironment();
    delete env.INGRESS_TEST_DATABASE_URL;
    expect(() => validateTestDatabaseEnvironment(env)).toThrow(/INGRESS_TEST_DATABASE_URL is required/);
  });

  it("accepts the isolated identity and overwrites inherited Prisma aliases", () => {
    const env = safeEnvironment();
    configureTestDatabaseEnvironment(env);
    expect(env.DATABASE_URL).toBe(env.TEST_DATABASE_URL);
    expect(env.WORKER_DATABASE_URL).toBe(env.WORKER_TEST_DATABASE_URL);
  });
});
