import { readFile } from "node:fs/promises";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const tenantTables = [
  "User", "Organization", "OrganizationMember", "Business", "BotSetting", "FAQ", "WhatsAppChannel", "WhatsAppOptIn", "WhatsAppTemplate",
  "KnowledgeDocument", "KnowledgeChunk", "Conversation", "Message", "Lead", "BookingRequest", "BookingAppointment", "AuditLog",
  "AIUsageRecord", "AIUsageCounter", "OutboundMessageJob", "WebhookEvent",
  "AutomationWorkflow", "AutomationWorkflowVersion", "AutomationExecution", "AutomationExecutionStep",
  "BroadcastCampaign", "BroadcastRecipient", "AiProviderSetting", "Contact", "ContactTag", "ContactTagAssignment", "ConversationNote", "ConversationAssignment", "BusinessNotification", "BusinessHoliday", "BusinessScheduleRule", "BusinessScheduleException", "BookingSetting", "OnboardingProgress", "TenantUsageCounter", "WorkflowRecoveryEvent", "DomainEvent",
];
const nonTenantTables = ["BetaInviteCode", "RateLimitCounter", "WorkerHeartbeat"];
const allExpected = [...tenantTables, ...nonTenantTables].sort();
const schema = await readFile(new URL("../prisma/schema.prisma", import.meta.url), "utf8");
const schemaModels = [...schema.matchAll(/^model\s+(\w+)\s*\{/gm)].map((match) => match[1]).sort();
const errors: string[] = [];
for (const model of schemaModels) if (!allExpected.includes(model)) errors.push(`Unclassified Prisma model/table: ${model}`);
for (const table of allExpected) if (!schemaModels.includes(table)) errors.push(`RLS inventory references missing Prisma model/table: ${table}`);

const connectionString = process.env.RUNTIME_TEST_DATABASE_URL ?? process.env.DATABASE_URL;
if (!connectionString) throw new Error("Set DATABASE_URL or RUNTIME_TEST_DATABASE_URL to a restricted runtime connection.");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 1, connectionTimeoutMillis: 5_000 }) });
try {
  const rows = await db.$queryRaw<Array<{ name: string; owner: string; rls: boolean; force: boolean; policy_count: number; policies: string }>>`
    SELECT c.relname AS name, pg_get_userbyid(c.relowner) AS owner,
      c.relrowsecurity AS rls, c.relforcerowsecurity AS force,
      (SELECT count(*)::int FROM pg_policies p WHERE p.schemaname = n.nspname AND p.tablename = c.relname) AS policy_count,
      COALESCE((SELECT string_agg(DISTINCT p.cmd, ',' ORDER BY p.cmd) FROM pg_policies p WHERE p.schemaname = n.nspname AND p.tablename = c.relname), '') AS policies
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r','p') AND c.relname = ANY(${allExpected})
    ORDER BY c.relname
  `;
  const present = new Set(rows.map((row) => row.name));
  for (const name of allExpected) if (!present.has(name)) errors.push(`Expected application table missing from PostgreSQL catalog: ${name}`);
  for (const row of rows) {
    if (tenantTables.includes(row.name) && (!row.rls || !row.force || row.policy_count < 1)) errors.push(`Tenant table ${row.name} must have RLS, FORCE RLS, and policies.`);
    if (["whatsapp_ai_runtime", "whatsapp_ai_worker", "whatsapp_ai_ingress"].includes(row.owner)) errors.push(`Application table ${row.name} is owned by app role ${row.owner}.`);
  }
  const roleRows = await db.$queryRaw<Array<{ role: string; superuser: boolean; bypass: boolean; owns: number }>>`
    SELECT r.rolname AS role, r.rolsuper AS superuser, r.rolbypassrls AS bypass,
      (SELECT count(*)::int FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'public' AND c.relkind IN ('r','p') AND c.relowner = r.oid) AS owns
    FROM pg_roles r WHERE r.rolname = ANY(ARRAY['whatsapp_ai_runtime','whatsapp_ai_worker','whatsapp_ai_ingress','whatsapp_ai_migrator'])
    ORDER BY r.rolname
  `;
  for (const role of roleRows) {
    if (role.superuser) errors.push(`${role.role} has SUPERUSER.`);
    if (role.bypass) errors.push(`${role.role} has BYPASSRLS.`);
    if (["whatsapp_ai_runtime", "whatsapp_ai_worker", "whatsapp_ai_ingress"].includes(role.role) && role.owns) errors.push(`${role.role} owns ${role.owns} public tables.`);
  }
  const functions = await db.$queryRaw<Array<{ signature: string; owner: string; search_path: string | null; acl_text: string | null; public_execute: boolean }>>`
    SELECT p.oid::regprocedure::text AS signature, pg_get_userbyid(p.proowner) AS owner,
      (SELECT setting FROM unnest(p.proconfig) setting WHERE setting LIKE 'search_path=%' LIMIT 1) AS search_path,
      p.proacl::text AS acl_text,
      EXISTS (SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS acl
        WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE') AS public_execute
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
    ORDER BY signature
  `;
  for (const fn of functions) {
    if (!fn.search_path?.startsWith("search_path=pg_catalog, public")) errors.push(`SECURITY DEFINER ${fn.signature} has an unsafe or missing search_path.`);
    if (fn.public_execute) errors.push(`SECURITY DEFINER ${fn.signature} is executable by PUBLIC (ACL ${fn.acl_text ?? "default"}).`);
  }
  const roleGrants = await db.$queryRaw<Array<{ signature: string; runtime: boolean; worker: boolean; ingress: boolean }>>`
    SELECT p.oid::regprocedure::text AS signature,
      has_function_privilege('whatsapp_ai_runtime', p.oid, 'EXECUTE') AS runtime,
      has_function_privilege('whatsapp_ai_worker', p.oid, 'EXECUTE') AS worker,
      has_function_privilege('whatsapp_ai_ingress', p.oid, 'EXECUTE') AS ingress
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' AND p.prosecdef
  `;
  const expectedCaller: Record<string, string> = {
    "lookup_user_for_auth(text)": "runtime",
    "lookup_user_id_by_email(text)": "runtime",
    "resolve_worker_channel(text)": "worker",
    "resolve_worker_outbound_job(text,timestampwithtimezone)": "worker",
    "ingest_meta_webhook(text,text,text,text[],integer,integer,text,text,text)": "ingress",
    "claim_expired_workflow_executions(integer,integer,integer)": "worker",
    "claim_domain_events(integer)": "worker",
  };
  for (const grant of roleGrants) {
    const signature = grant.signature.replaceAll(" ", "");
    const intended = expectedCaller[signature];
    if (!intended) errors.push(`Unexpected SECURITY DEFINER function: ${grant.signature}.`);
    for (const caller of ["runtime", "worker", "ingress"] as const) {
      if (grant[caller] !== (caller === intended)) errors.push(`Unexpected ${caller} EXECUTE grant on ${grant.signature}.`);
    }
  }
  for (const signature of Object.keys(expectedCaller)) if (!roleGrants.some((grant) => grant.signature.replaceAll(" ", "") === signature)) errors.push(`Expected SECURITY DEFINER function is missing: ${signature}.`);
  console.log("Table | RLS | FORCE | Policies | Policy commands | Owner");
  for (const row of rows) console.log(`${row.name} | ${row.rls} | ${row.force} | ${row.policy_count} | ${row.policies || "none"} | ${row.owner}`);
  console.log(`SECURITY DEFINER functions audited: ${functions.length}; application roles audited: ${roleRows.length}`);
} finally {
  await db.$disconnect();
}

for (const error of errors) console.error(error);
if (errors.length) process.exitCode = 1;
else console.log(`RLS catalog coverage passed for ${tenantTables.length} tenant tables and ${nonTenantTables.length} platform/control tables.`);
