import { createHash, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AutomationExecutionStatus } from "@/generated/prisma/client";
import { setTransactionContext } from "@/lib/database/tenant-context";
import { prisma } from "@/lib/db";
import { cleanupOrganizations, fixturePrisma, seedWorkspace, tenantTransaction, type RlsFixtureContext } from "@/tests/rls-test-helpers";
import { recoverExpiredWorkflowBatch } from "@/lib/queue/worker-service";

const enabled = Boolean(process.env.RUNTIME_TEST_DATABASE_URL && process.env.WORKER_TEST_DATABASE_URL);
const suffix = randomUUID();
const organizationId = `recover_org_${suffix}`;
let context: RlsFixtureContext;
let channelId = "";
const db = () => fixturePrisma();
let phoneCounter = 0;
const definition = {
  nodes: [
    { id: "trigger", kind: "trigger.incoming_message", label: "Incoming message", position: { x: 0, y: 0 }, config: {} },
    { id: "end", kind: "conversation.end", label: "Finish", position: { x: 200, y: 0 }, config: {} },
  ],
  edges: [{ id: "edge", source: "trigger", target: "end" }],
};

async function seedExecution(input: { suffix: string; attempts: number }) {
  const externalMessageId = `recover_message_${suffix}_${phoneCounter + 1}`;
  const conversationId = (await db().conversation.create({ data: { businessId: context.businessId, whatsappChannelId: channelId, customerPhone: `+155500${(++phoneCounter).toString().padStart(5, "0")}` } })).id;
  await db().message.create({ data: { businessId: context.businessId, conversationId, whatsappChannelId: channelId, direction: "INBOUND", role: "CUSTOMER", messageType: "text", content: "Hello", channelMessageId: externalMessageId, deliveryStatus: "RECEIVED" } });
  const workflowId = `recover_workflow_${suffix}_${phoneCounter}`;
  await db().automationWorkflow.create({ data: { id: workflowId, organizationId, businessId: context.businessId, name: "Recovery test", status: "DRAFT", draftDefinition: definition } });
  const version = await db().automationWorkflowVersion.create({ data: { workflowId, version: 1, definition } });
  await db().automationWorkflow.update({ where: { id: workflowId }, data: { status: "ACTIVE", activeVersion: 1 } });
  const idempotencyKey = createHash("sha256").update(`${workflowId}:1:${externalMessageId}`).digest("hex");
  const execution = await db().automationExecution.create({ data: {
    organizationId, businessId: context.businessId, workflowId, workflowVersionId: version.id, conversationId,
    triggerEventId: externalMessageId, idempotencyKey, attempts: input.attempts, status: AutomationExecutionStatus.RUNNING,
    leaseAt: new Date(Date.now() - 120_000), startedAt: new Date(Date.now() - 120_000),
  } });
  return { executionId: execution.id, conversationId };
}

describe.skipIf(!enabled)("independent workflow execution recovery", () => {
  beforeAll(async () => {
    const seeded = await seedWorkspace({ userId: `recover_owner_${suffix}`, email: `recover_owner_${suffix}@example.test`, organizationId, businessId: `recover_business_${suffix}`, name: "Recovery test" });
    if (!seeded) throw new Error("Workflow recovery fixture could not be created.");
    context = { userId: seeded.user.id, organizationId, businessId: seeded.business.id, role: "OWNER" };
    channelId = `recover_channel_${suffix}`;
    await db().whatsAppChannel.create({ data: { id: channelId, businessId: context.businessId, phoneNumberId: `recover_phone_${suffix}`, connectionStatus: "CONNECTED" } });
  });
  afterAll(async () => cleanupOrganizations([organizationId]));

  it("claims expired executions once and resumes the pinned workflow past completed work", async () => {
    const fixture = await seedExecution({ suffix: `one_${suffix}`, attempts: 1 });
    const result = await recoverExpiredWorkflowBatch(10);
    expect(result.results).toContainEqual({ executionId: fixture.executionId, status: "SUCCEEDED" });
    const execution = await tenantTransaction(context, (tx) => tx.automationExecution.findFirstOrThrow({ where: { id: fixture.executionId, businessId: context.businessId }, include: { steps: { orderBy: [{ startedAt: "asc" }, { id: "asc" }] }, recoveryEvents: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } } }));
    expect(execution.status).toBe("SUCCEEDED");
    expect(execution.attempts).toBe(2);
    expect(execution.steps.map((step) => step.nodeId)).toEqual(["trigger", "end"]);
    expect(execution.recoveryEvents.map((event) => event.type)).toEqual(["AUTOMATIC_RETRY_CLAIMED", "RECOVERED"]);
  });


  it("allows manual retry state changes only under the scoped retry context", async () => {
    const fixture = await seedExecution({ suffix: `manual_${suffix}`, attempts: 1 });
    await db().automationExecution.update({ where: { id: fixture.executionId }, data: { status: "FAILED", completedAt: new Date(), leaseAt: null, errorCode: "node_execution_failed" } });
    const ordinary = await tenantTransaction(context, (tx) => tx.automationExecution.updateMany({ where: { id: fixture.executionId, businessId: context.businessId, status: "FAILED" }, data: { status: "RUNNING", attempts: { increment: 1 } } }));
    expect(ordinary.count).toBe(0);
    const scoped = await prisma.$transaction(async (tx) => {
      await setTransactionContext(tx, context, "automation_retry");
      return tx.automationExecution.updateMany({ where: { id: fixture.executionId, businessId: context.businessId, status: "FAILED" }, data: { status: "RUNNING", attempts: { increment: 1 }, leaseAt: new Date(), retryAfter: null } });
    });
    expect(scoped.count).toBe(1);
  });

  it("dead-letters an expired execution at its attempt limit", async () => {
    const fixture = await seedExecution({ suffix: `max_${suffix}`, attempts: 5 });
    const result = await recoverExpiredWorkflowBatch(10);
    expect(result.results).toContainEqual({ executionId: fixture.executionId, status: "dead_letter" });
    const execution = await tenantTransaction(context, (tx) => tx.automationExecution.findFirstOrThrow({ where: { id: fixture.executionId, businessId: context.businessId }, include: { recoveryEvents: true } }));
    expect(execution.status).toBe("DEAD_LETTER");
    expect(execution.errorCode).toBe("automation_execution_attempts_exhausted");
    expect(execution.recoveryEvents.map((event) => event.type)).toEqual(["DEAD_LETTERED"]);
  });
});
