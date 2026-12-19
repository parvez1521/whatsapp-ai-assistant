import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  getOnboardingState,
  ONBOARDING_STEP_KEYS,
  updateOnboardingStep,
} from "@/lib/onboarding/onboarding-service";
import {
  addFixtureMember,
  cleanupOrganizations,
  seedUser,
  seedWorkspace,
  tenantTransaction,
  type RlsFixtureContext,
} from "@/tests/rls-test-helpers";

const suffix = randomUUID().slice(0, 8);
const orgA = `org_onb_a_${suffix}`;
const orgB = `org_onb_b_${suffix}`;
const bizA = `biz_onb_a_${suffix}`;
const bizB = `biz_onb_b_${suffix}`;
const userA = `user_onb_a_${suffix}`;
const userB = `user_onb_b_${suffix}`;
const agentA = `agent_onb_a_${suffix}`;

const ctxA: RlsFixtureContext = { userId: userA, organizationId: orgA, businessId: bizA, role: "OWNER" };
const ctxB: RlsFixtureContext = { userId: userB, organizationId: orgB, businessId: bizB, role: "OWNER" };
const ctxAgentA: RlsFixtureContext = { userId: agentA, organizationId: orgA, businessId: bizA, role: "AGENT" };

describe("onboarding progress service & RLS isolation", () => {
  beforeAll(async () => {
    await seedWorkspace({ userId: userA, email: `${userA}@example.test`, organizationId: orgA, businessId: bizA, name: `Onb A ${suffix}` });
    await seedWorkspace({ userId: userB, email: `${userB}@example.test`, organizationId: orgB, businessId: bizB, name: `Onb B ${suffix}` });
    await seedUser({ id: agentA, email: `${agentA}@example.test` });
    await addFixtureMember(ctxA, agentA, "AGENT");
  });

  afterAll(async () => {
    await cleanupOrganizations([orgA, orgB], [userA, userB, agentA]);
  });

  it("persists resumable step transitions (complete, skip, reopen) and sets completedAt", async () => {
    const initial = await tenantTransaction(ctxA, (tx) => getOnboardingState(tx, ctxA));
    expect(initial.currentStep).toBe("business_profile");
    expect(initial.completedAt).toBeNull();

    const afterStep1 = await tenantTransaction(ctxA, (tx) =>
      updateOnboardingStep(tx, ctxA, { step: "business_profile", action: "complete" }),
    );
    expect(afterStep1.currentStep).toBe("whatsapp_channel");
    expect(afterStep1.steps.business_profile.status).toBe("completed");

    // Skip whatsapp_channel -> advances to knowledge_base
    const afterSkip = await tenantTransaction(ctxA, (tx) =>
      updateOnboardingStep(tx, ctxA, { step: "whatsapp_channel", action: "skip", note: "Pending Meta token" }),
    );
    expect(afterSkip.currentStep).toBe("knowledge_base");
    expect(afterSkip.steps.whatsapp_channel.status).toBe("skipped");

    // Complete remaining steps -> currentStep becomes "completed" and completedAt is set
    for (const key of ONBOARDING_STEP_KEYS.slice(2)) {
      await tenantTransaction(ctxA, (tx) =>
        updateOnboardingStep(tx, ctxA, { step: key, action: "complete" }),
      );
    }
    const resumed = await tenantTransaction(ctxA, (tx) => getOnboardingState(tx, ctxA));
    expect(resumed.currentStep).toBe("completed");
    expect(resumed.completedAt).not.toBeNull();

    // Reopen whatsapp_channel -> clears completedAt and sets currentStep back
    const reopened = await tenantTransaction(ctxA, (tx) =>
      updateOnboardingStep(tx, ctxA, { step: "whatsapp_channel", action: "reopen" }),
    );
    expect(reopened.currentStep).toBe("whatsapp_channel");
    expect(reopened.completedAt).toBeNull();
  });

  it("enforces RLS tenant isolation and AGENT write denial on OnboardingProgress", async () => {
    const bRows = await tenantTransaction(ctxB, (tx) =>
      tx.onboardingProgress.findMany({ where: { businessId: bizA } }),
    );
    expect(bRows).toHaveLength(0);

    await expect(
      tenantTransaction(ctxB, (tx) =>
        tx.onboardingProgress.create({
          data: { organizationId: orgA, businessId: bizA, currentStep: "completed", steps: {} },
        }),
      ),
    ).rejects.toBeDefined();

    await expect(
      tenantTransaction(ctxAgentA, (tx) =>
        tx.onboardingProgress.updateMany({ where: { businessId: bizA }, data: { currentStep: "completed" } }),
      ),
    ).resolves.toEqual({ count: 0 });
  });
});
