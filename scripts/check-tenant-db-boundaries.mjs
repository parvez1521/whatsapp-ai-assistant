import { access, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import process from "node:process";

const root = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const roots = ["app", "lib", "workers"];
const skip = /(?:\.test|\.spec)\.[cm]?[jt]sx?$/;
const knownGlobalAccess = new Map([
  ["app/api/auth/signup/route.ts", "initial user/organization/business bootstrap before a tenant exists"],
  ["lib/auth/config.ts", "email/password identity lookup before identity can be verified"],
  ["lib/database/tenant-context.ts", "verified web-session transaction coordinator"],
  ["lib/database/worker-tenant-context.ts", "trusted persisted channel/job-lease resolution before worker tenant reads"],
  ["lib/health/health-service.ts", "platform health/readiness check querying SELECT 1 and WorkerHeartbeat"],
  ["lib/queue/worker-service.ts", "queue claim, lease recovery, completion and global infrastructure cleanup"],
  ["lib/rate-limit/postgres.ts", "shared infrastructure abuse-prevention counters"],
  ["lib/services/audit-service.ts", "explicit platform/bootstrap audit fallback; tenant audit accepts a transaction"],
  ["workers/healthcheck.ts", "worker process health probe"],
  ["workers/webhook-worker.ts", "worker process composition and queue polling"],
]);

const tenantRepositories = [
  "lib/services/business-service.ts", "lib/services/dashboard-service.ts", "lib/services/crm-service.ts",
  "lib/services/conversation-service.ts", "lib/services/contact-service.ts", "lib/services/organization-service.ts",
  "lib/ai/services/knowledge-service.ts",
  "lib/ai/services/retrieval-service.ts", "lib/ai/services/usage-service.ts", "lib/ai/services/ai-provider-settings-service.ts", "lib/whatsapp/channel-service.ts",
];
const tenantEntryPoints = [
  "app/api/businesses/current/route.ts", "app/api/bot-settings/current/route.ts", "app/api/faqs/route.ts",
  "app/api/faqs/[faqId]/route.ts", "app/api/knowledge/route.ts", "app/api/knowledge/[documentId]/route.ts",
  "app/api/knowledge/upload/route.ts", "app/api/ai/playground/route.ts", "app/api/ai/usage/route.ts",
  "app/api/conversations/route.ts", "app/api/conversations/[conversationId]/route.ts",
  "app/api/conversations/[conversationId]/assignment/route.ts", "app/api/conversations/[conversationId]/messages/route.ts", "app/api/conversations/[conversationId]/notes/route.ts",
  "app/api/contacts/route.ts", "app/api/contacts/[contactId]/tags/route.ts", "app/api/contact-tags/route.ts", "app/api/contact-tags/[tagId]/route.ts",
  "app/api/leads/route.ts", "app/api/leads/[leadId]/route.ts", "app/api/bookings/route.ts",
  "app/api/bookings/[bookingId]/route.ts", "app/api/organizations/route.ts", "app/api/organizations/current/route.ts",
  "app/api/organizations/members/route.ts", "app/api/organizations/members/[memberId]/route.ts",
  "app/api/settings/whatsapp/route.ts", "app/api/settings/whatsapp/[channelId]/route.ts",
  "app/api/settings/whatsapp/[channelId]/verify/route.ts",
  "app/(app)/dashboard/page.tsx", "app/(app)/conversations/page.tsx", "app/(app)/conversations/[conversationId]/page.tsx", "app/(app)/contacts/page.tsx",
  "app/(app)/leads/page.tsx", "app/(app)/bookings/page.tsx", "app/(app)/settings/knowledge/page.tsx",
  "app/(app)/settings/organization/page.tsx", "app/(app)/settings/team/page.tsx",
  "app/(app)/settings/whatsapp/page.tsx", "app/(app)/settings/ai-usage/page.tsx", "app/api/settings/ai-models/route.ts", "app/(app)/settings/ai-models/page.tsx",
];

async function exists(file) {
  try { await access(path.join(root, file)); return true; } catch { return false; }
}
async function collect(dir) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return []; }
  const files = [];
  for (const entry of entries) {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await collect(absolute));
    else if (/\.[cm]?[jt]sx?$/.test(entry.name) && !skip.test(entry.name)) files.push(absolute);
  }
  return files;
}

const errors = [];
const findings = [];
const contents = new Map();
for (const base of roots) {
  for (const file of await collect(path.join(root, base))) {
    const source = await readFile(file, "utf8");
    const relative = path.relative(root, file).split(path.sep).join("/");
    contents.set(relative, source);
    if (/(?:from\s*["']@\/lib\/db["']|import\s*\{[^}]*\bprisma\b[^}]*\}\s*from\s*["']@\/lib\/db["']|\bprisma\.[A-Za-z_$])/.test(source)) findings.push(relative);
  }
}

for (const file of findings) if (!knownGlobalAccess.has(file)) errors.push(`UNREVIEWED global Prisma access: ${file}`);
for (const file of knownGlobalAccess.keys()) if (await exists(file) && !findings.includes(file)) errors.push(`Stale global Prisma exception: ${file}`);

for (const file of tenantRepositories) {
  const source = contents.get(file);
  if (!source) { errors.push(`Missing tenant repository contract: ${file}`); continue; }
  if (!source.includes("DatabaseTransaction")) errors.push(`Tenant repository does not accept a transaction client: ${file}`);
  if (!/\bcontext\b/.test(source)) errors.push(`Tenant repository has no verified tenant context parameter: ${file}`);
  if (/(?:from\s*["']@\/lib\/db["']|\bprisma\.[A-Za-z_$])/.test(source)) errors.push(`Tenant repository directly uses global Prisma: ${file}`);
}

for (const file of tenantEntryPoints) {
  const source = contents.get(file);
  if (!source) { errors.push(`Missing tenant entry point: ${file}`); continue; }
  if (!source.includes("withApiTenantContext") && !source.includes("withTenantContext") && !source.includes("withVerifiedUserContext")) {
    errors.push(`Tenant entry point does not validate and carry tenant context: ${file}`);
  }
  if (/(?:from\s*["']@\/lib\/db["']|\bprisma\.[A-Za-z_$])/.test(source)) errors.push(`Tenant entry point directly uses global Prisma: ${file}`);
}

const workerBusiness = contents.get("lib/services/receptionist-service.ts") ?? "";
if (!workerBusiness.includes("withWorkerChannelContext")) errors.push("Worker message processing must resolve a persisted channel before tenant data access.");
const workerScope = contents.get("lib/database/worker-tenant-context.ts") ?? "";
for (const marker of ["withWorkerChannelContext", "withWorkerOutboundContext", "lockedAt", "organizationId", "businessId"]) {
  if (!workerScope.includes(marker)) errors.push(`Worker tenant-context contract is missing ${marker}.`);
}
const retrieval = contents.get("lib/ai/services/retrieval-service.ts") ?? "";
if (!retrieval.includes('kc."businessId" = ${context.businessId}') || !retrieval.includes('f."businessId" = ${context.businessId}')) {
  errors.push("Knowledge chunk and FAQ full-text retrieval must filter by verified context.businessId.");
}

for (const error of errors) console.error(error);
if (errors.length) process.exitCode = 1;
console.log(`Reviewed global Prisma paths: ${findings.length}`);
for (const file of findings) console.log(`KNOWN: ${file} â€” ${knownGlobalAccess.get(file)}`);
console.log(`Verified ${tenantRepositories.length} transaction-bound repositories and ${tenantEntryPoints.length} tenant entry points.`);
