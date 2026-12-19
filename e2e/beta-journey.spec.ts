import { expect, test } from "@playwright/test";
import { createCipheriv, randomBytes, randomUUID } from "node:crypto";
import { Client } from "pg";

const widths = [1440, 1024, 768, 390, 320];

test("Phase 7.4 end-to-end beta journey on isolated DB with fakes across five viewports", async ({ page }) => {
  test.setTimeout(180_000);
  const dbUrl = process.env.MIGRATION_TEST_DATABASE_URL;
  test.skip(!dbUrl, "MIGRATION_TEST_DATABASE_URL must point to isolated 127.0.0.1:55439 DB.");

  const suffix = Date.now();
  const inviteCode = `BETA-QA-${suffix}`;
  const email = `phase74-qa-${suffix}@example.com`;
  const password = `QaPass!${suffix}`;
  const businessName = `Phase 74 QA Clinic ${suffix}`;

  const client = new Client({ connectionString: dbUrl });
  await client.connect();

  let createdOrgId: string | null = null;
  let createdUserId: string | null = null;

  try {
    await client.query(
      `INSERT INTO "BetaInviteCode" ("id", "code", "note", "maxUses", "usedCount", "updatedAt")
       VALUES ($1, $2, $3, 1, 0, NOW())`,
      [randomUUID(), inviteCode, "Phase 7.4 Playwright QA"],
    );

    // 1. Signup + Beta Invite Gate
    await page.goto("/sign-up");
    await expect(page.getByLabel("Beta invite code")).toBeVisible();
    await page.getByLabel("Your name").fill("Phase 74 Owner");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByLabel("Timezone").fill("UTC");
    await page.getByLabel("Business name").fill(businessName);
    await page.getByLabel("Business category").fill("Dental clinic");
    await page.getByLabel("Beta invite code").fill(inviteCode);
    await page.getByRole("button", { name: "Create workspace" }).click();
    await page.waitForTimeout(2000);
    if (page.url().includes("/sign-in")) {
      await page.getByRole("textbox", { name: "Email" }).fill(email);
      await page.getByRole("textbox", { name: "Password" }).fill(password);
      await page.getByRole("button", { name: "Continue" }).click();
    }
    await expect(page.getByRole("link", { name: "Onboarding" })).toBeVisible({ timeout: 20_000 });

    const orgRes = await client.query(
      `SELECT om."organizationId", om."userId", b."id" AS "businessId"
       FROM "User" u
       JOIN "OrganizationMember" om ON om."userId" = u."id"
       JOIN "Business" b ON b."organizationId" = om."organizationId"
       WHERE u."email" = $1`,
      [email],
    );
    expect(orgRes.rows).toHaveLength(1);
    createdOrgId = orgRes.rows[0].organizationId;
    createdUserId = orgRes.rows[0].userId;
    const businessId: string = orgRes.rows[0].businessId;

    // 2. Onboarding wizard + 5-viewport check
    await page.goto("/onboarding");
    await expect(page.getByText("1. Business profile & timezone").first()).toBeVisible();
    await page.getByRole("button", { name: "Mark complete" }).first().click();
    await expect(page.getByText("Completed", { exact: true }).first()).toBeVisible();

    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, `onboarding overflow at ${width}px`).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `docs/phase7-browser-qa/onboarding-${width}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // 3. Knowledge Base entry
    await page.goto("/settings/knowledge");
    await expect(page.getByRole("heading", { name: "Business knowledge" }).first()).toBeVisible();
    await page.getByLabel("Title").first().fill("Consultation Hours");
    await page.getByLabel("Business information").first().fill("We are open Monday to Friday from 09:00 to 17:00 UTC.");
    await page.getByRole("button", { name: "Save information" }).first().click();
    await expect(page.getByText("Knowledge entry saved.").first()).toBeVisible();

    // 4. Booking Schedule
    await page.goto("/settings/booking");
    await expect(page.getByRole("heading", { name: "Booking availability" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Save booking settings" }).first().click();
    await expect(page.getByText("Booking settings and weekly schedule saved.").first()).toBeVisible();

    // 5. Seed synthetic channel + conversation + booking request before template sync, booking confirm & opt-in QA
    const channelId = randomUUID();
    const conversationId = randomUUID();
    const bookingRequestId = randomUUID();
    const encKeyHex = process.env.WHATSAPP_CREDENTIAL_ENCRYPTION_KEY;
    expect(encKeyHex, "WHATSAPP_CREDENTIAL_ENCRYPTION_KEY must be set for QA").toMatch(/^[a-f0-9]{64}$/i);
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", Buffer.from(encKeyHex!, "hex"), iv);
    cipher.setAAD(Buffer.from(`whatsapp-cloud-api:channel-token:v1:${businessId}:${channelId}`, "utf8"));
    const encryptedAccessToken = Buffer.concat([cipher.update("qa-fake-token", "utf8"), cipher.final()]).toString("hex");
    const encryptionAuthTag = cipher.getAuthTag().toString("hex");
    await client.query(
      `INSERT INTO "WhatsAppChannel" ("id", "businessId", "displayName", "displayPhoneNumber", "phoneNumberId", "whatsappBusinessAccountId", "encryptedAccessToken", "encryptionIv", "encryptionAuthTag", "encryptionKeyVersion", "connectionStatus", "updatedAt")
       VALUES ($1, $2, 'QA Fake Channel', '+15550007400', $3, $4, $5, $6, $7, 1, 'CONNECTED', NOW())`,
      [channelId, businessId, `qa-pnid-${suffix}`, `qa-waba-${suffix}`, encryptedAccessToken, iv.toString("hex"), encryptionAuthTag],
    );
    await client.query(
      `INSERT INTO "Conversation" ("id", "businessId", "whatsappChannelId", "customerPhone", "customerName", "updatedAt")
       VALUES ($1, $2, $3, '+15550007401', 'QA Customer', NOW())`,
      [conversationId, businessId, channelId],
    );
    await client.query(
      `INSERT INTO "BookingRequest" ("id", "businessId", "conversationId", "name", "phone", "serviceRequested", "preferredDateText", "preferredTimeText", "requestedSlotStartAt", "requestedSlotEndAt", "status", "updatedAt")
       VALUES ($1, $2, $3, 'QA Customer', '+15550007401', 'Dental Checkup', '2027-01-11', '10:00', '2027-01-11T10:00:00Z', '2027-01-11T10:30:00Z', 'NEW', NOW())`,
      [bookingRequestId, businessId, conversationId],
    );

    // 6. Template Catalog (fake sync, never APPROVED) + 5-viewport check
    await page.goto("/settings/templates", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "WhatsApp templates" }).first()).toBeVisible();
    const [syncResp] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/settings/whatsapp/templates") && r.request().method() === "POST"),
      page.getByRole("button", { name: "Sync templates" }).first().click(),
    ]);
    expect(syncResp.status(), await syncResp.text()).toBe(200);
    await expect(page.getByText("appointment_reminder").first()).toBeVisible();
    await expect(page.getByText("APPROVED", { exact: true })).toHaveCount(0);

    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, `settings/templates overflow at ${width}px`).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `docs/phase7-browser-qa/templates-${width}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // 7. Simulated conversation in AI Playground
    await page.goto("/settings/playground");
    await expect(page.getByRole("heading", { name: "Test your assistant" }).first()).toBeVisible();
    await page.getByPlaceholder("Ask your assistant…").first().fill("What are your consultation hours?");
    await page.getByRole("button", { name: "Send test" }).first().click();
    await expect(page.getByText("Intent:").first()).toBeVisible({ timeout: 15_000 });

    // 8. Booking request -> Confirm against availability + 5-viewport check
    await page.goto("/bookings");
    await expect(page.getByRole("heading", { name: /Bookings/ })).toBeVisible();
    await page.getByRole("button", { name: "Confirm against availability" }).first().click();
    await expect(page.getByText("CONFIRMED").first()).toBeVisible({ timeout: 10_000 });

    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, `bookings overflow at ${width}px`).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `docs/phase7-browser-qa/bookings-${width}.png`, fullPage: true });
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // 9. Conversation template opt-in & eligibility check
    await page.goto(`/conversations/${conversationId}`);
    await expect(page.getByText("Template opt-in status").first()).toBeVisible();
    await page.getByRole("button", { name: "Record opt-in" }).first().click();
    await expect(page.getByText("Opted in", { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  } finally {
    if (createdOrgId) {
      await client.query(`DELETE FROM "Organization" WHERE "id" = $1`, [createdOrgId]);
    }
    if (createdUserId) {
      await client.query(`DELETE FROM "User" WHERE "id" = $1`, [createdUserId]);
    }
    await client.query(`DELETE FROM "BetaInviteCode" WHERE "code" = $1`, [inviteCode]);
    await client.end();
  }
});
