import { expect, test } from "@playwright/test";

const email = process.env.PHASE63B_QA_EMAIL;
const password = process.env.PHASE63B_QA_PASSWORD;
const widths = [1440, 1024, 768, 390, 320];

test("booking settings and bookings dashboard work and stay contained across five widths", async ({ page }) => {
  test.setTimeout(120_000);
  test.skip(!email || !password, "Set the isolated Phase 6.3B.3 synthetic fixture credentials.");

  await page.goto("/sign-in");
  await page.getByRole("textbox", { name: "Email" }).fill(email!);
  await page.getByRole("textbox", { name: "Password" }).fill(password!);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("link", { name: "Bookings" })).toBeVisible();

  await page.goto("/settings/booking");
  await expect(page.getByRole("heading", { name: "Booking availability" })).toBeVisible();
  await expect(page.getByLabel("Slot duration (minutes)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save booking settings" })).toBeVisible();

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, `settings/booking overflow at ${width}px`).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `docs/phase6-3b-browser-qa/settings-booking-${width}.png`, fullPage: true });
  }

  await page.goto("/bookings");
  await expect(page.getByRole("heading", { name: /Bookings/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm against availability" }).first()).toBeVisible();

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(scrollWidth, `bookings overflow at ${width}px`).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `docs/phase6-3b-browser-qa/bookings-${width}.png`, fullPage: true });
  }
});
