import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanupOrganizations, fixturePrisma, seedWorkspace, tenantTransaction } from "@/tests/rls-test-helpers";
import {
  disconnectWhatsAppChannel, getConnectChannelId, getTenantChannelCredential, listWhatsAppChannels,
  persistConnectedChannel, persistChannelCredentials, sendWhatsAppTextMessageWithCredential, toPublicWhatsAppChannel, verifiedStoredChannel, verifyWhatsAppCredentials,
} from "@/lib/whatsapp/channel-service";
import { metaCloudApi } from "@/lib/whatsapp/providers/meta-cloud-api";
import { encryptWhatsAppToken } from "@/lib/whatsapp/credential-service";

const suffix = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
const ids = { orgA: `channel_org_a_${suffix}`, orgB: `channel_org_b_${suffix}`, businessA: `channel_biz_a_${suffix}`, businessB: `channel_biz_b_${suffix}`, ownerA: `channel_owner_a_${suffix}`, ownerB: `channel_owner_b_${suffix}`, channelA: `channel_a_${suffix}`, channelB: `channel_b_${suffix}`, phoneA: `91${Date.now()}`, phoneB: `92${Date.now()}` };
const contextA = { userId: ids.ownerA, organizationId: ids.orgA, businessId: ids.businessA, role: "OWNER" as const };
const contextB = { userId: ids.ownerB, organizationId: ids.orgB, businessId: ids.businessB, role: "OWNER" as const };
const prisma = fixturePrisma();

describe("transaction-scoped WhatsApp channel credentials", () => {
  const sendSpy = vi.spyOn(metaCloudApi, "sendTextMessage");
  const verifySpy = vi.spyOn(metaCloudApi, "verifyChannel");

  beforeAll(async () => {
    await seedWorkspace({ userId: ids.ownerA, email: `${ids.ownerA}@example.test`, organizationId: ids.orgA, businessId: ids.businessA, name: "Channel A" });
    await seedWorkspace({ userId: ids.ownerB, email: `${ids.ownerB}@example.test`, organizationId: ids.orgB, businessId: ids.businessB, name: "Channel B" });
    const credentialA = encryptWhatsAppToken({ token: "tenant-a-token-test", channelId: ids.channelA, businessId: ids.businessA });
    const credentialB = encryptWhatsAppToken({ token: "tenant-b-token-test", channelId: ids.channelB, businessId: ids.businessB });
    await prisma.whatsAppChannel.createMany({ data: [
      { id: ids.channelA, businessId: ids.businessA, phoneNumberId: ids.phoneA, connectionStatus: "CONNECTED", ...credentialA },
      { id: ids.channelB, businessId: ids.businessB, phoneNumberId: ids.phoneB, connectionStatus: "CONNECTED", ...credentialB },
    ] });
    sendSpy.mockResolvedValue({ ok: true, messageId: "wamid_mock", errorCode: null, ambiguous: false });
    verifySpy.mockImplementation(async ({ phoneNumberId }) => ({ ok: true, phoneNumber: { id: phoneNumberId, displayPhoneNumber: "+1 555 000 9004", verifiedName: "Test Business" } }));
  });

  afterAll(async () => {
    sendSpy.mockRestore(); verifySpy.mockRestore();
    await cleanupOrganizations([ids.orgA, ids.orgB]);
  });

  it("selects only a channel belonging to the tenant context", async () => {
    const a = await tenantTransaction(contextA, (tx) => getTenantChannelCredential(tx, contextA, ids.channelA));
    const b = await tenantTransaction(contextB, (tx) => getTenantChannelCredential(tx, contextB, ids.channelB));
    const forged = await tenantTransaction(contextA, (tx) => getTenantChannelCredential(tx, contextA, ids.channelB));
    expect(forged).toBeNull();
    await Promise.all([
      sendWhatsAppTextMessageWithCredential({ channel: a!, recipientPhone: "15550009001", text: "A" }),
      sendWhatsAppTextMessageWithCredential({ channel: b!, recipientPhone: "15550009002", text: "B" }),
    ]);
    expect(sendSpy.mock.calls.map((call) => call[1]).sort()).toEqual(["tenant-a-token-test", "tenant-b-token-test"]);
    expect(await tenantTransaction(contextA, (tx) => listWhatsAppChannels(tx, contextA))).toHaveLength(1);
  });

  it("verifies outside the transaction, persists encrypted credentials, and disconnects tenant-scoped", async () => {
    const phoneNumberId = `93${Date.now()}`;
    const channelId = await tenantTransaction(contextA, (tx) => getConnectChannelId(tx, contextA, phoneNumberId));
    const verified = await verifyWhatsAppCredentials({ phoneNumberId, wabaId: `94${Date.now()}`, accessToken: "new-tenant-token-value" });
    const connected = await tenantTransaction(contextA, (tx) => persistConnectedChannel(tx, contextA, {
      channelId, phoneNumberId, whatsappBusinessAccountId: `94${Date.now()}`, accessToken: "new-tenant-token-value", verified,
    }));
    expect(connected.connectionStatus).toBe("CONNECTED");
    expect(toPublicWhatsAppChannel(connected)).not.toHaveProperty("encryptedAccessToken");

    const rejectedPhone = `95${Date.now()}`;
    verifySpy.mockResolvedValueOnce({ ok: false, errorCode: "meta_190", ambiguous: false });
    await expect(verifyWhatsAppCredentials({ phoneNumberId: rejectedPhone, wabaId: "bad", accessToken: "invalid" })).rejects.toMatchObject({ status: 422 });
    expect(await prisma.whatsAppChannel.findUnique({ where: { phoneNumberId: rejectedPhone } })).toBeNull();

    await expect(verifyWhatsAppCredentials({ phoneNumberId: ids.phoneB, wabaId: "foreign", accessToken: "another" })).resolves.toBeDefined();
    await expect(prisma.$transaction((tx) => persistConnectedChannel(tx, contextA, {
      channelId: `foreign_${suffix}`, phoneNumberId: ids.phoneB, whatsappBusinessAccountId: "foreign", accessToken: "another", verified,
    }))).rejects.toMatchObject({ status: 409 });

    const rotated = await verifyWhatsAppCredentials({ phoneNumberId: connected.phoneNumberId, wabaId: connected.whatsappBusinessAccountId!, accessToken: "rotated-tenant-token" });
    const updated = await tenantTransaction(contextA, (tx) => persistChannelCredentials(tx, contextA, connected.id, {
      phoneNumberId: connected.phoneNumberId, whatsappBusinessAccountId: connected.whatsappBusinessAccountId!, accessToken: "rotated-tenant-token", verified: rotated,
    }));
    const stored = await tenantTransaction(contextA, (tx) => getTenantChannelCredential(tx, contextA, connected.id));
    expect(verifiedStoredChannel(stored!)).toBeDefined();
    const disconnected = await tenantTransaction(contextA, (tx) => disconnectWhatsAppChannel(tx, contextA, connected.id));
    expect(disconnected.connectionStatus).toBe("DISCONNECTED");
    expect(disconnected.encryptedAccessToken).toBeNull();
    expect(updated.lastVerifiedAt).toBeInstanceOf(Date);
  });
});
