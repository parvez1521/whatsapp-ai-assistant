import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { encryptWhatsAppToken } from "@/lib/whatsapp/credential-service";
import {
  listChannelTemplates,
  syncChannelTemplates,
  type MetaTemplateClient,
} from "@/lib/whatsapp/template-sync-service";
import {
  addFixtureMember,
  cleanupOrganizations,
  seedUser,
  seedWorkspace,
  tenantTransaction,
  type RlsFixtureContext,
} from "@/tests/rls-test-helpers";

const suffix = randomUUID().slice(0, 8);
const orgA = `org_tpl_a_${suffix}`;
const orgB = `org_tpl_b_${suffix}`;
const bizA = `biz_tpl_a_${suffix}`;
const bizB = `biz_tpl_b_${suffix}`;
const userA = `user_tpl_a_${suffix}`;
const userB = `user_tpl_b_${suffix}`;
const agentA = `agent_tpl_a_${suffix}`;

const ctxA: RlsFixtureContext = { userId: userA, organizationId: orgA, businessId: bizA, role: "OWNER" };
const ctxB: RlsFixtureContext = { userId: userB, organizationId: orgB, businessId: bizB, role: "OWNER" };
const ctxAgentA: RlsFixtureContext = { userId: agentA, organizationId: orgA, businessId: bizA, role: "AGENT" };

describe("WhatsApp template sync service & RLS isolation (fakes only)", () => {
  let channelAId = "";

  beforeAll(async () => {
    await seedWorkspace({ userId: userA, email: `${userA}@example.test`, organizationId: orgA, businessId: bizA, name: `Tpl A ${suffix}` });
    await seedWorkspace({ userId: userB, email: `${userB}@example.test`, organizationId: orgB, businessId: bizB, name: `Tpl B ${suffix}` });
    await seedUser({ id: agentA, email: `${agentA}@example.test` });
    await addFixtureMember(ctxA, agentA, "AGENT");

    const channelId = randomUUID();
    const encrypted = encryptWhatsAppToken({
      token: `fake-token-${suffix}`,
      channelId,
      businessId: bizA,
    });
    await tenantTransaction(ctxA, async (tx) => {
      const ch = await tx.whatsAppChannel.create({
        data: {
          id: channelId,
          businessId: bizA,
          phoneNumberId: `pn_tpl_${suffix}`,
          whatsappBusinessAccountId: `waba_${suffix}`,
          encryptedAccessToken: encrypted.encryptedAccessToken,
          encryptionIv: encrypted.encryptionIv,
          encryptionAuthTag: encrypted.encryptionAuthTag,
          encryptionKeyVersion: encrypted.encryptionKeyVersion,
          connectionStatus: "CONNECTED",
        },
      });
      channelAId = ch.id;
    });
  });

  afterAll(async () => {
    await cleanupOrganizations([orgA, orgB], [userA, userB, agentA]);
  });

  it("syncs paginated templates, tracks status changes, and marks deleted templates as MISSING", async () => {
    const pagedClient: MetaTemplateClient = {
      async listTemplates({ after }) {
        if (!after) {
          return {
            data: [
              {
                id: "meta_1",
                name: "booking_reminder",
                language: "en_US",
                category: "UTILITY",
                status: "APPROVED",
                components: [{ type: "BODY", text: "Hi {{1}}, reminder for {{2}}." }],
              },
            ],
            nextCursor: "page2",
          };
        }
        return {
          data: [
            {
              id: "meta_2",
              name: "promo_offer",
              language: "en_US",
              category: "MARKETING",
              status: "PENDING",
              components: [{ type: "BODY", text: "Special offer!" }],
            },
          ],
          nextCursor: null,
        };
      },
    };

    const first = await tenantTransaction(ctxA, (tx) =>
      syncChannelTemplates(tx, ctxA, { channelId: channelAId, client: pagedClient, now: new Date("2026-12-18T10:00:00Z") }),
    );
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.syncedCount).toBe(2);
      expect(first.markedMissing).toBe(0);
      expect(first.statusChanges).toHaveLength(2);
    }

    // Second sync: booking_reminder becomes PAUSED, promo_offer deleted at Meta -> MISSING
    const secondClient: MetaTemplateClient = {
      async listTemplates() {
        return {
          data: [
            {
              id: "meta_1",
              name: "booking_reminder",
              language: "en_US",
              category: "UTILITY",
              status: "PAUSED",
              components: [{ type: "BODY", text: "Hi {{1}}, reminder for {{2}}." }],
            },
          ],
          nextCursor: null,
        };
      },
    };

    const second = await tenantTransaction(ctxA, (tx) =>
      syncChannelTemplates(tx, ctxA, { channelId: channelAId, client: secondClient, now: new Date("2026-12-18T11:00:00Z") }),
    );
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.syncedCount).toBe(1);
      expect(second.markedMissing).toBe(1);
      expect(second.statusChanges).toEqual([
        { name: "booking_reminder", language: "en_US", previousStatus: "APPROVED", nextStatus: "PAUSED" },
        { name: "promo_offer", language: "en_US", previousStatus: "PENDING", nextStatus: "MISSING" },
      ]);
    }
  });

  it("keeps last known status and records lastSyncError when fake Meta API fails", async () => {
    const failingClient: MetaTemplateClient = {
      async listTemplates() {
        throw new Error("Meta 503 upstream unavailable");
      },
    };

    const res = await tenantTransaction(ctxA, (tx) =>
      syncChannelTemplates(tx, ctxA, { channelId: channelAId, client: failingClient }),
    );
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toContain("503");

    const rows = await tenantTransaction(ctxA, (tx) => listChannelTemplates(tx, ctxA, channelAId));
    expect(rows.find((r) => r.name === "booking_reminder")?.status).toBe("PAUSED");
    expect(rows.every((r) => r.lastSyncError?.includes("503"))).toBe(true);
  });

  it("enforces RLS tenant isolation and AGENT write denial on WhatsAppTemplate", async () => {
    const bRows = await tenantTransaction(ctxB, (tx) => listChannelTemplates(tx, ctxB));
    expect(bRows).toHaveLength(0);

    await expect(
      tenantTransaction(ctxB, (tx) =>
        tx.whatsAppTemplate.create({
          data: {
            organizationId: orgA,
            businessId: bizA,
            channelId: channelAId,
            wabaId: `waba_${suffix}`,
            name: "forged",
            language: "en_US",
            category: "UTILITY",
            status: "APPROVED",
            components: [],
          },
        }),
      ),
    ).rejects.toBeDefined();

    await expect(
      tenantTransaction(ctxAgentA, (tx) =>
        tx.whatsAppTemplate.updateMany({ where: { businessId: bizA }, data: { status: "APPROVED" } }),
      ),
    ).resolves.toEqual({ count: 0 });
  });
});
