import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { configureTestDatabaseEnvironment } from "./test-database-safety.mjs";

configureTestDatabaseEnvironment(process.env);

const password = process.env.PHASE635_QA_PASSWORD;
const statePath = process.env.PHASE635_QA_STATE_PATH ?? "/tmp/wa-phase635-browser-fixture.json";
const migrationUrl = process.env.MIGRATION_TEST_DATABASE_URL;
if (!password || !migrationUrl) throw new Error("Isolated Phase 6.3A.5.3 browser fixture settings are required.");
const qaPassword = password;

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: migrationUrl, max: 2 }) });
type FixtureState = { email: string; userId: string; organizationId: string; businessId: string; workflowId: string };

async function seed() {
  if (existsSync(statePath)) throw new Error("Fixture state already exists; refusing to overwrite it.");
  const suffix = randomUUID().replaceAll("-", "");
  const state: FixtureState = {
    email: `phase635-owner-${suffix}@example.invalid`,
    userId: `phase635_user_${suffix}`,
    organizationId: `phase635_org_${suffix}`,
    businessId: `phase635_business_${suffix}`,
    workflowId: `phase635_workflow_${suffix}`,
  };
  const organizationName = "Phase 6.3A.5.3 QA Studio";
  const definition = {
    nodes: [
      { id: "trigger", kind: "trigger.incoming_message", label: "Incoming message", position: { x: 80, y: 180 }, config: {} },
      { id: "ai", kind: "ai.reply", label: "Answer from knowledge", position: { x: 380, y: 180 }, config: {} },
      { id: "finish", kind: "conversation.end", label: "Complete", position: { x: 680, y: 180 }, config: {} },
    ],
    edges: [{ id: "trigger-ai", source: "trigger", target: "ai" }, { id: "ai-finish", source: "ai", target: "finish" }],
  };

  await db.user.create({ data: { id: state.userId, email: state.email, name: "Phase 6.3A.5.3 QA Owner", passwordHash: await bcrypt.hash(qaPassword, 10) } });
  await db.organization.create({ data: { id: state.organizationId, name: organizationName } });
  await db.organizationMember.create({ data: { organizationId: state.organizationId, userId: state.userId, role: "OWNER" } });
  await db.business.create({ data: {
    id: state.businessId, organizationId: state.organizationId, name: organizationName, category: "Synthetic QA", timezone: "UTC",
    botSetting: { create: { escalationMessage: "A teammate will follow up.", toneOfVoice: "Friendly" } },
  } });
  await db.automationWorkflow.create({ data: {
    id: state.workflowId, organizationId: state.organizationId, businessId: state.businessId,
    name: "Phase 6.3A.5.3 responsive editor QA", draftDefinition: definition as never,
  } });

  writeFileSync(statePath, JSON.stringify({ ...state, organizationName }) + "\n", { mode: 0o600, flag: "wx" });
  process.stdout.write(JSON.stringify({ email: state.email, workflowId: state.workflowId }) + "\n");
}

async function cleanup() {
  const state = JSON.parse(readFileSync(statePath, "utf8")) as FixtureState & { organizationName: string };
  if (!state.email.startsWith("phase635-owner-") || !state.email.endsWith("@example.invalid") ||
      !state.userId.startsWith("phase635_user_") || !state.organizationId.startsWith("phase635_org_") ||
      !state.businessId.startsWith("phase635_business_") || !state.workflowId.startsWith("phase635_workflow_") ||
      state.organizationName !== "Phase 6.3A.5.3 QA Studio") {
    throw new Error("Refusing cleanup: fixture identity is not a Phase 6.3A.5.3 synthetic workspace.");
  }
  const [user, organization, membership, business, workflow] = await Promise.all([
    db.user.findUnique({ where: { id: state.userId }, select: { id: true, email: true } }),
    db.organization.findUnique({ where: { id: state.organizationId }, select: { id: true, name: true } }),
    db.organizationMember.findUnique({ where: { organizationId_userId: { organizationId: state.organizationId, userId: state.userId } }, select: { role: true } }),
    db.business.findUnique({ where: { id: state.businessId }, select: { id: true, organizationId: true } }),
    db.automationWorkflow.findUnique({ where: { id: state.workflowId }, select: { id: true, organizationId: true, businessId: true } }),
  ]);
  if (user?.email !== state.email || organization?.name !== state.organizationName ||
      membership?.role !== "OWNER" ||
      business?.organizationId !== state.organizationId || workflow?.organizationId !== state.organizationId || workflow?.businessId !== state.businessId) {
    throw new Error("Refusing cleanup: stored fixture ownership does not match the recorded synthetic QA identity.");
  }
  await db.organization.delete({ where: { id: state.organizationId } });
  await db.user.delete({ where: { id: state.userId } });
  rmSync(statePath);
  process.stdout.write("Removed only the verified Phase 6.3A.5.3 synthetic workspace and owner.\n");
}

try {
  if (process.argv.includes("--cleanup")) await cleanup();
  else await seed();
} finally {
  await db.$disconnect();
}
