import { expect, test } from "@playwright/test";

const email = process.env.PHASE63C_QA_EMAIL;
const password = process.env.PHASE63C_QA_PASSWORD;
const conversationId = process.env.PHASE63C_QA_CONVERSATION_ID;
const widths = [1440, 1024, 768, 390, 320];

test("templates dashboard and conversation opt-in stay usable and contained across five widths", async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(!email || !password || !conversationId, "Set the isolated Phase 6.3C.4 synthetic fixture credentials.");

  await page.goto("/sign-in");
  await page.getByRole("textbox", { name: "Email" }).fill(email!);
  await page.getByRole("textbox", { name: "Password" }).fill(password!);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();

  await page.goto("/settings/templates");
  await expect(page.getByRole("heading", { name: "WhatsApp templates" })).toBeVisible();
  await page.getByRole("button", { name: "Sync templates" }).click();
  await expect(page.getByText("appointment_reminder").first()).toBeVisible();
  // Fixtures must never be shown as APPROVED
  await expect(page.getByText("APPROVED", { exact: true })).toHaveCount(0);

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, `settings/templates overflow at ${width}px`).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `docs/phase6-3c-browser-qa/settings-templates-${width}.png`, fullPage: true });
  }

  await page.goto(`/conversations/${conversationId}`);
  await expect(page.getByText("Template opt-in status")).toBeVisible();

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, `conversation opt-in overflow at ${width}px`).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `docs/phase6-3c-browser-qa/conversation-opt-in-${width}.png`, fullPage: true });
  }
});
