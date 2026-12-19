import { PrismaPg } from "@prisma/adapter-pg";
import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";

type RoleState = { role: string; superuser: boolean; bypassRls: boolean; ownsTables: number; canCreateSchemaObjects: boolean };
const runtimeUrl = process.env.RUNTIME_TEST_DATABASE_URL;
const workerUrl = process.env.WORKER_TEST_DATABASE_URL;
const migrationUrl = process.env.MIGRATION_TEST_DATABASE_URL;
const ingressUrl = process.env.INGRESS_TEST_DATABASE_URL;
const enabled = Boolean(runtimeUrl && workerUrl && migrationUrl && ingressUrl);

function client(connectionString: string) {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 1, connectionTimeoutMillis: 5_000 }) });
}

const runtime = enabled ? client(runtimeUrl!) : null;
const worker = enabled ? client(workerUrl!) : null;
const migration = enabled ? client(migrationUrl!) : null;
const ingress = enabled ? client(ingressUrl!) : null;

async function roleState(db: PrismaClient): Promise<RoleState> {
  const [state] = await db.$queryRaw<RoleState[]>`
    SELECT current_user AS role,
      r.rolsuper AS superuser,
      r.rolbypassrls AS "bypassRls",
      (SELECT count(*)::int FROM pg_tables t WHERE t.schemaname = 'public' AND t.tableowner = current_user) AS "ownsTables",
      has_schema_privilege(current_user, 'public', 'CREATE') AS "canCreateSchemaObjects"
    FROM pg_roles r WHERE r.rolname = current_user
  `;
  return state;
}

describe.skipIf(!enabled)("restricted PostgreSQL roles", () => {
  afterAll(async () => {
    await Promise.all([runtime?.$disconnect(), worker?.$disconnect(), migration?.$disconnect(), ingress?.$disconnect()]);
  });

  it("keeps runtime and worker non-owner roles without superuser or RLS bypass", async () => {
    const [app, queue] = await Promise.all([roleState(runtime!), roleState(worker!)]);
    expect(app).toMatchObject({ role: "whatsapp_ai_runtime", superuser: false, bypassRls: false, ownsTables: 0, canCreateSchemaObjects: false });
    expect(queue).toMatchObject({ role: "whatsapp_ai_worker", superuser: false, bypassRls: false, ownsTables: 0, canCreateSchemaObjects: false });
  });

  it("gives the migration role schema creation access without superuser status", async () => {
    const migrator = await roleState(migration!);
    expect(migrator).toMatchObject({ role: "whatsapp_ai_migrator", superuser: false, bypassRls: false, canCreateSchemaObjects: true });
  });

  it("allows the worker to access queue tables while the app runtime retains business table access", async () => {
    await expect(worker!.webhookEvent.count()).resolves.toBeGreaterThanOrEqual(0);
    await expect(worker!.outboundMessageJob.count()).resolves.toBeGreaterThanOrEqual(0);
    await expect(runtime!.organizationMember.count()).resolves.toBeGreaterThanOrEqual(0);
  });

  it("keeps the worker away from identity, owner-only table deletion, and unrelated tables", async () => {
    const [state] = await worker!.$queryRaw<Array<{ canReadUsers: boolean; canReadMemberships: boolean; canDeleteMessages: boolean; canReadWebhook: boolean }>>`
      SELECT has_table_privilege(current_user, 'public."User"', 'SELECT') AS "canReadUsers",
        has_table_privilege(current_user, 'public."OrganizationMember"', 'SELECT') AS "canReadMemberships",
        has_table_privilege(current_user, 'public."Message"', 'DELETE') AS "canDeleteMessages",
        has_table_privilege(current_user, 'public."WebhookEvent"', 'SELECT') AS "canReadWebhook"
    `;
    expect(state).toEqual({ canReadUsers: false, canReadMemberships: true, canDeleteMessages: false, canReadWebhook: true });
  });

  it("gives ingress only function execution, with no direct channel or event table access", async () => {
    const [state] = await ingress!.$queryRaw<Array<{ role: string; canReadChannels: boolean; canReadEvents: boolean; canExecuteIngress: boolean }>>`
      SELECT current_user AS role,
        has_table_privilege(current_user, 'public."WhatsAppChannel"', 'SELECT') AS "canReadChannels",
        has_table_privilege(current_user, 'public."WebhookEvent"', 'INSERT') AS "canReadEvents",
      has_function_privilege(current_user, 'public.ingest_meta_webhook(text,text,text,text[],integer,integer,text,text,text)', 'EXECUTE') AS "canExecuteIngress"
    `;
    expect(state).toEqual({ role: "whatsapp_ai_ingress", canReadChannels: false, canReadEvents: false, canExecuteIngress: true });
  });
});
