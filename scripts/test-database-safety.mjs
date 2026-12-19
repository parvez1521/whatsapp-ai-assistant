const REQUIRED_ROLE_URLS = [
  "RUNTIME_TEST_DATABASE_URL",
  "WORKER_TEST_DATABASE_URL",
  "MIGRATION_TEST_DATABASE_URL",
  "INGRESS_TEST_DATABASE_URL",
];
const EXPECTED_ROLE_USERS = Object.freeze({
  TEST_DATABASE_URL: "whatsapp_ai_runtime",
  RUNTIME_TEST_DATABASE_URL: "whatsapp_ai_runtime",
  WORKER_TEST_DATABASE_URL: "whatsapp_ai_worker",
  MIGRATION_TEST_DATABASE_URL: "whatsapp_ai_migrator",
  INGRESS_TEST_DATABASE_URL: "whatsapp_ai_ingress",
});

const EXPECTED_IDENTITY = Object.freeze({
  hostname: "127.0.0.1",
  port: "55439",
  database: "whatsapp_ai_receptionist",
});

function parseTarget(value, name) {
  if (!value) throw new Error(`${name} is required; database tests are blocked.`);
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be a valid PostgreSQL connection URL; database tests are blocked.`);
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error(`${name} must use PostgreSQL; database tests are blocked.`);
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  const username = decodeURIComponent(url.username);
  const target = { hostname: url.hostname, port: url.port || "5432", database };
  if (Object.values(target).some((part) => !part)) {
    throw new Error(`${name} is missing a database target; database tests are blocked.`);
  }
  if (username !== EXPECTED_ROLE_USERS[name]) {
    throw new Error(`${name} must use its restricted test role; database tests are blocked.`);
  }
  return target;
}

export function validateTestDatabaseEnvironment(env) {
  const primary = parseTarget(env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
  if (
    primary.hostname !== EXPECTED_IDENTITY.hostname ||
    primary.port !== EXPECTED_IDENTITY.port ||
    primary.database !== EXPECTED_IDENTITY.database
  ) {
    throw new Error("TEST_DATABASE_URL does not identify the approved isolated test database; database tests are blocked.");
  }

  for (const name of REQUIRED_ROLE_URLS) {
    const roleTarget = parseTarget(env[name], name);
    if (
      roleTarget.hostname !== primary.hostname ||
      roleTarget.port !== primary.port ||
      roleTarget.database !== primary.database
    ) {
      throw new Error(`${name} does not match the approved isolated test database; database tests are blocked.`);
    }
  }
  return true;
}

export function configureTestDatabaseEnvironment(env) {
  validateTestDatabaseEnvironment(env);
  verifyIsolatedContainer(env);
  // These aliases are consumed by application code and Prisma. Set them only
  // after the explicit isolated target and all restricted role targets pass.
  env.DATABASE_URL = env.TEST_DATABASE_URL;
  env.WORKER_DATABASE_URL = env.WORKER_TEST_DATABASE_URL;
  env.WEBHOOK_INGRESS_DATABASE_URL = env.INGRESS_TEST_DATABASE_URL;
}

function verifyIsolatedContainer(env) {
  // GitHub Actions creates a fresh PostgreSQL service container per job and
  // pins it to the same non-default host port in ci.yml. Local runs must prove
  // the retained Compose service and named data volume are present and healthy.
  if (env.GITHUB_ACTIONS === "true") {
    if (env.CI !== "true") throw new Error("CI test database identity is not verified; database tests are blocked.");
    return;
  }
  let identity;
  try {
    identity = execFileSync("docker", [
      "inspect",
      "wa-phase632-postgres-1",
      "--format",
      '{{.State.Status}}|{{.State.Health.Status}}|{{index .Config.Labels "com.docker.compose.project"}}|{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql/data"}}{{.Name}}{{end}}{{end}}',
    ], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    throw new Error("The isolated PostgreSQL Compose container could not be verified; database tests are blocked.");
  }
  if (identity !== "running|healthy|wa-phase632|wa-phase632_postgres-data") {
    throw new Error("The isolated PostgreSQL Compose identity or retained data volume does not match; database tests are blocked.");
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    configureTestDatabaseEnvironment(process.env);
    process.stdout.write("Test database target and isolated Compose volume verified; connection details redacted.\n");
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
import { execFileSync } from "node:child_process";

