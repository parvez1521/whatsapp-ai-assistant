import { expect, test } from "@playwright/test";

const email = process.env.PHASE634_QA_EMAIL;
const ownerBEmail = process.env.PHASE634_QA_OWNER_B_EMAIL;
const password = process.env.PHASE634_QA_PASSWORD;
const workflowId = process.env.PHASE634_QA_WORKFLOW_ID;

test("synthetic workflow editor connection, deletion, save, publish, and condition interactions", async ({ page, browser }) => {
  test.setTimeout(60_000);
  test.skip(!email || !ownerBEmail || !password || !workflowId, "Set synthetic Phase 6.3A.5 browser fixture credentials and workflow ID.");
  await page.goto("/sign-in");
  await page.getByRole("textbox", { name: "Email" }).fill(email!);
  await page.getByRole("textbox", { name: "Password" }).fill(password!);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("link", { name: "Automations" })).toBeVisible();
  await page.goto(`/automations/${workflowId}`);
  await expect(page.locator("footer").getByText("6 steps · 6 connections · Graph is valid", { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/Saved/).first()).toBeVisible();

  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("alertdialog", { name: "Publish this workflow?" })).toContainText("Validation passed");
  await expect(page.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("alertdialog", { name: "Publish this workflow?" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("button", { name: "Publish workflow" }).click();
  await expect(page.locator(".workflow-notice")).toContainText(/Version \d+ published/);
  await page.getByRole("button", { name: "Versions" }).click();
  await expect(page.getByRole("heading", { name: "Published versions" })).toBeVisible();
  await expect(page.locator(".workflow-properties").getByText(/Version 1/)).toBeVisible();
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.locator(".workflow-notice")).toContainText("Version 2 is live for new incoming messages.");
  await page.getByRole("button", { name: "Restore" }).click();
  await expect(page.locator(".workflow-notice")).toContainText("Version 1 is live for new incoming messages.");

  await page.getByRole("button", { name: "Add AI business reply step" }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.locator(".workflow-notice")).toContainText("Fix the validation items");
  await expect(page.getByRole("alertdialog", { name: "Publish this workflow?" })).toBeHidden();
  const destination = page.getByLabel("Connection destination");
  await destination.selectOption({ label: "Complete" });
  await expect(destination.locator("option:checked")).toHaveText("Complete");
  await page.getByRole("button", { name: "Create connection" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("footer").getByText("7 steps · 7 connections · 1 validation item", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("group", { name: "Connection from AI business reply to Complete" })).toBeVisible();

  await page.getByRole("button", { name: "Add Capture or update lead step" }).click();
  const pointerNode = page.locator('.react-flow__node[aria-label="Workflow step: Capture or update lead"]');
  const pointerSource = pointerNode.getByLabel("Connect from Capture or update lead");
  const completeTarget = page.locator('.react-flow__node[aria-label="Workflow step: Complete"]').getByLabel("Connect to Complete");
  await pointerSource.dragTo(completeTarget, { steps: 8, force: true });
  await expect(page.getByRole("group", { name: "Connection from Capture or update lead to Complete" })).toBeVisible();
  await expect(page.locator("footer").getByText("8 steps · 8 connections · 2 validation items", { exact: true }).first()).toBeVisible();
  await page.getByRole("group", { name: "Connection from Capture or update lead to Complete" }).click({ force: true });
  await page.getByRole("button", { name: "Delete selected connection" }).click();
  await expect(page.getByRole("alertdialog", { name: "Delete this connection?" })).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator("footer").getByText("8 steps · 7 connections · 3 validation items", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Delete node" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator("footer").getByText("7 steps · 7 connections · 1 validation item", { exact: true }).first()).toBeVisible();

  await page.locator('.react-flow__node[aria-label="Workflow step: AI business reply"]').click();
  await page.getByRole("button", { name: "Delete node" }).click();
  await expect(page.getByRole("alertdialog", { name: "Delete this step?" })).toContainText("connected path(s)");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Delete node" })).toBeFocused();
  await expect(page.locator("footer").getByText("7 steps · 7 connections · 1 validation item", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Delete node" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.locator("footer").getByText("6 steps · 6 connections · Graph is valid", { exact: true }).first()).toBeVisible();

  const name = page.getByRole("textbox", { name: "Workflow name" });
  await name.fill("Phase 6.3A.5 synthetic editor QA");
  await expect(page.getByText(/Unsaved changes/)).toBeVisible();
  const navigationDialogPromise = page.waitForEvent("dialog").then(async (dialog) => {
    expect(dialog.message()).toContain("unsaved workflow changes");
    await dialog.dismiss();
  });
  await page.getByRole("link", { name: "Back to automations" }).click();
  await navigationDialogPromise;
  await expect(name).toHaveValue("Phase 6.3A.5 synthetic editor QA");
  await page.route(`**/api/automations/${workflowId}`, async (route) => route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "Synthetic save failure." }) }));
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".workflow-notice")).toContainText("Synthetic save failure.");
  await page.unroute(`**/api/automations/${workflowId}`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".workflow-notice")).toContainText("Draft saved");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Workflow name" })).toHaveValue("Phase 6.3A.5 synthetic editor QA");
  await expect(page.locator("footer").getByText("6 steps · 6 connections · Graph is valid", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Versions" }).click();
  await expect(page.locator(".workflow-properties").getByText("Version 1").locator("..")).toContainText("Live");

  await page.getByRole("button", { name: "Add AND / OR conditions step" }).click();
  await expect(page.getByRole("heading", { name: "Build condition" })).toBeVisible();
  await page.getByRole("button", { name: "Add OR group" }).click();
  await expect(page.getByRole("region", { name: "OR condition group, level 2" })).toBeVisible();
  await page.getByLabel("Group operator").first().selectOption("OR");
  await expect(page.getByText(/Preview:/)).toBeVisible();
  await expect(page.getByText("Condition structure is valid.")).toBeVisible();
  await page.screenshot({ path: "docs/phase6-3a5-browser-qa/condition-builder-1440.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: "Build condition" })).toBeVisible();
  await page.screenshot({ path: "docs/phase6-3a5-browser-qa/condition-builder-390.png", fullPage: true });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".workflow-notice")).toContainText("Draft saved");
  await page.reload();
  await expect(page.locator("footer").getByText("7 steps · 6 connections · 2 validation items", { exact: true }).first()).toBeVisible();

  await page.goto("/notifications");
  await expect(page.getByRole("status").filter({ hasText: "2 unread" }).first()).toBeVisible();
  await expect(page.getByRole("main").getByText("Phase 6.3A.5 synthetic notification 1", { exact: true })).toBeVisible();
  await page.screenshot({ path: "docs/phase6-3a5-browser-qa/notifications-unread-390.png", fullPage: true });
  await page.getByRole("button", { name: "Mark read" }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "1 unread" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Mark all read" }).click();
  await expect(page.getByRole("status").filter({ hasText: "0 unread" }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByRole("status").filter({ hasText: "0 unread" }).first()).toBeVisible();
  await page.screenshot({ path: "docs/phase6-3a5-browser-qa/notifications-empty-390.png", fullPage: true });

  const tenantBContext = await browser.newContext();
  const tenantBPage = await tenantBContext.newPage();
  await tenantBPage.goto("/sign-in");
  await tenantBPage.getByRole("textbox", { name: "Email" }).fill(ownerBEmail!);
  await tenantBPage.getByRole("textbox", { name: "Password" }).fill(password!);
  await tenantBPage.getByRole("button", { name: "Continue" }).click();
  await expect(tenantBPage.getByRole("link", { name: "Notifications" })).toBeVisible();
  await tenantBPage.goto("/notifications");
  await expect(tenantBPage.getByRole("heading", { name: "You’re all caught up" })).toBeVisible();
  await expect(tenantBPage.getByRole("status").filter({ hasText: "0 unread" }).first()).toBeVisible();
  await tenantBContext.close();
});
