import { randomUUID, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { processInboundAutomation } from "@/lib/automation/engine/workflow-executor";
import { workerPrisma } from "@/lib/database/worker-db";

const connectionString = process.env.MIGRATION_TEST_DATABASE_URL;
const agentPassword = process.env.PHASE633_QA_AGENT_PASSWORD;
const adminPassword = process.env.PHASE633_QA_ADMIN_PASSWORD;
const ownerBPassword = process.env.PHASE633_QA_OWNER_B_PASSWORD;
if (!connectionString || !agentPassword || !adminPassword || !ownerBPassword) throw new Error("Browser QA fixture credentials and the restricted test migrator URL are required.");
const parsedUrl = new URL(connectionString);
if (parsedUrl.hostname !== "127.0.0.1" || parsedUrl.port !== "55439" || parsedUrl.pathname !== "/whatsapp_ai_receptionist") throw new Error("Refusing to seed outside the retained isolated Phase 6.3A.2 database.");

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 2 }) });
const emails = {
  ownerA: "phase633-owner@example.invalid",
  adminA: "phase633-admin@example.invalid",
  agentA: "phase633-agent@example.invalid",
  ownerB: "phase633-owner-b@example.invalid",
};

async function cleanup() {
  const memberRows = await db.organizationMember.findMany({ where: { user: { email: { in: Object.values(emails) } } }, select: { organizationId: true } });
  const ownedRows = await db.organizationMember.findMany({ where: { user: { email: emails.ownerA } }, select: { organizationId: true } });
  await db.organization.deleteMany({ where: { id: { in: [...new Set([...memberRows, ...ownedRows].map(({ organizationId }) => organizationId))] } } });
  await db.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
  process.stdout.write("Removed synthetic Phase 6.3A.3 browser QA workspaces and users.\n");
}

async function createUser(email: string, name: string, password: string) {
  return db.user.upsert({ where: { email }, update: { passwordHash: await bcrypt.hash(password, 10), name }, create: { email, passwordHash: await bcrypt.hash(password, 10), name } });
}

async function seed() {
  const ownerA = await db.user.findUniqueOrThrow({ where: { email: emails.ownerA } });
  const orgA = await db.organizationMember.findFirstOrThrow({ where: { userId: ownerA.id, role: "OWNER" }, include: { organization: { include: { business: true } } } });
  if (!orgA.organization.business) throw new Error("Synthetic owner has no business workspace.");
  const { organizationId, organization: { business } } = orgA;
  const [admin, agent] = await Promise.all([createUser(emails.adminA, "Phase 6.3A.3 QA Admin", adminPassword!), createUser(emails.agentA, "Phase 6.3A.3 QA Agent", agentPassword!)]);
  await db.organizationMember.upsert({ where: { organizationId_userId: { organizationId, userId: admin.id } }, update: { role: "ADMIN" }, create: { organizationId, userId: admin.id, role: "ADMIN" } });
  await db.organizationMember.upsert({ where: { organizationId_userId: { organizationId, userId: agent.id } }, update: { role: "AGENT" }, create: { organizationId, userId: agent.id, role: "AGENT" } });

  const ownerB = await createUser(emails.ownerB, "Phase 6.3A.3 QA Owner B", ownerBPassword!);
  let orgB = await db.organization.findFirst({ where: { members: { some: { userId: ownerB.id } } }, include: { business: true } });
  if (!orgB) {
    orgB = await db.organization.create({ data: { name: "Phase 6.3A.3 Tenant B", members: { create: { userId: ownerB.id, role: "OWNER" } }, business: { create: { name: "Phase 6.3A.3 Tenant B", category: "Test", botSetting: { create: { escalationMessage: "A teammate will follow up.", toneOfVoice: "Warm" } } } } }, include: { business: true } });
  }

  const channel = await db.whatsAppChannel.upsert({ where: { phoneNumberId: `phase633_fake_${organizationId}` }, update: { connectionStatus: "CONNECTED" }, create: {
    businessId: business.id, phoneNumberId: `phase633_fake_${organizationId}`, connectionStatus: "CONNECTED", displayName: "Synthetic QA only",
  } });
  const inboundId = `phase633-retry-${randomUUID()}`;
  const conversation = await db.conversation.create({ data: { businessId: business.id, whatsappChannelId: channel.id, customerName: "Synthetic Customer", customerPhone: `+1555${randomUUID().replaceAll("-", "").slice(0, 7)}` } });
  await db.message.create({ data: { businessId: business.id, conversationId: conversation.id, whatsappChannelId: channel.id, direction: "INBOUND", role: "CUSTOMER", messageType: "text", content: "Please help with my repair request.", channelMessageId: inboundId, deliveryStatus: "RECEIVED" } });

  const retryDefinition = {
    nodes: [
      { id: "trigger", kind: "trigger.incoming_message", label: "Incoming message", position: { x: 0, y: 0 }, config: {} },
      { id: "note", kind: "conversation.internal_note", label: "Save private retry note", position: { x: 220, y: 0 }, config: { content: "Synthetic retry completed safely." } },
      { id: "end", kind: "conversation.end", label: "Complete", position: { x: 440, y: 0 }, config: {} },
    ],
    edges: [{ id: "retry-a", source: "trigger", target: "note" }, { id: "retry-b", source: "note", target: "end" }],
  };
  const retryWorkflow = await db.automationWorkflow.create({ data: { organizationId, businessId: business.id, name: "Synthetic manual retry", draftDefinition: retryDefinition } });
  const retryVersion = await db.automationWorkflowVersion.create({ data: { workflowId: retryWorkflow.id, version: 1, definition: retryDefinition } });
  await db.automationWorkflow.update({ where: { id: retryWorkflow.id }, data: { status: "ACTIVE", activeVersion: retryVersion.version } });
  const retryKey = createHash("sha256").update(`${retryWorkflow.id}:1:${inboundId}`).digest("hex");
  const retryExecution = await db.automationExecution.create({ data: { organizationId, businessId: business.id, workflowId: retryWorkflow.id, workflowVersionId: retryVersion.id, conversationId: conversation.id, triggerEventId: inboundId,
    sourceType: "WHATSAPP_MESSAGE", sourceId: inboundId, correlationId: `inbound:${inboundId}`, workflowDepth: 0, idempotencyKey: retryKey, attempts: 1, status: "FAILED", errorCode: "node_execution_failed", completedAt: new Date(), leaseAt: null } });
  const t0 = new Date(Date.now() - 1_000);
  await db.automationExecutionStep.createMany({ data: [
    { executionId: retryExecution.id, nodeId: "trigger", status: "SUCCEEDED", attempts: 1, startedAt: t0, completedAt: t0, resultSummary: { matched: true, nodeLabel: "Incoming message" } },
    { executionId: retryExecution.id, nodeId: "note", status: "FAILED", attempts: 1, startedAt: t0, completedAt: new Date(), errorCode: "node_execution_failed", resultSummary: { nodeLabel: "Save private retry note" } },
  ] });

  const timelineInboundId = `phase633-timeline-${randomUUID()}`;
  const timelineConversation = await db.conversation.create({ data: { businessId: business.id, whatsappChannelId: channel.id, customerName: "Timeline Guest", customerPhone: `+1555${randomUUID().replaceAll("-", "").slice(0, 7)}` } });
  await db.message.create({ data: { businessId: business.id, conversationId: timelineConversation.id, whatsappChannelId: channel.id, direction: "INBOUND", role: "CUSTOMER", messageType: "text", content: "Please help with a repair appointment.", channelMessageId: timelineInboundId, deliveryStatus: "RECEIVED" } });
  const timelineDefinition = {
    nodes: [
      { id: "trigger", kind: "trigger.incoming_message", label: "Customer trigger", position: { x: 0, y: 0 }, config: {} },
      { id: "condition", kind: "condition.keyword", label: "Check for help", position: { x: 180, y: 0 }, config: { keyword: "help" } },
      { id: "lead", kind: "crm.capture_lead", label: "Capture lead", position: { x: 360, y: 0 }, config: { serviceNeeded: "Repair" } },
      { id: "notify", kind: "conversation.notify_team", label: "Notify team", position: { x: 540, y: 0 }, config: { title: "New repair lead", body: "Review the synthetic repair request.", audience: "OWNERS_ADMINS" } },
      { id: "end", kind: "conversation.end", label: "Completed", position: { x: 720, y: 0 }, config: {} },
    ],
    edges: [{ id: "timeline-a", source: "trigger", target: "condition" }, { id: "timeline-b", source: "condition", target: "lead", sourceHandle: "true" }, { id: "timeline-c", source: "condition", target: "end", sourceHandle: "false" }, { id: "timeline-d", source: "lead", target: "notify" }, { id: "timeline-e", source: "notify", target: "end" }],
  };
  const timelineWorkflow = await db.automationWorkflow.create({ data: { organizationId, businessId: business.id, name: "Synthetic execution timeline", priority: 1, draftDefinition: timelineDefinition } });
  const timelineVersion = await db.automationWorkflowVersion.create({ data: { workflowId: timelineWorkflow.id, version: 1, definition: timelineDefinition } });
  await db.automationWorkflow.update({ where: { id: timelineWorkflow.id }, data: { status: "ACTIVE", activeVersion: timelineVersion.version } });
  const timelineRun = await processInboundAutomation({ phoneNumberId: channel.phoneNumberId, workflowId: timelineWorkflow.id, conversationId: timelineConversation.id,
    message: { phoneNumberId: channel.phoneNumberId, customerPhone: timelineConversation.customerPhone, customerName: timelineConversation.customerName ?? undefined, externalMessageId: timelineInboundId, messageType: "text", text: "Please help with a repair appointment.", providerTimestamp: new Date() } });
  if (timelineRun.status !== "SUCCEEDED") throw new Error(`Synthetic timeline execution did not succeed: ${timelineRun.status ?? "unknown"}`);

  process.stdout.write(JSON.stringify({ ownerA: emails.ownerA, agentA: emails.agentA, ownerB: emails.ownerB, organizationA: organizationId, organizationB: orgB.id, retryExecutionId: retryExecution.id, timelineExecutionId: (await db.automationExecution.findFirstOrThrow({ where: { workflowId: timelineWorkflow.id, triggerEventId: timelineInboundId }, select: { id: true } })).id }) + "\n");
}

try {
  if (process.argv.includes("--cleanup")) await cleanup();
  else await seed();
} finally {
  await db.$disconnect();
  await workerPrisma.$disconnect();
}
