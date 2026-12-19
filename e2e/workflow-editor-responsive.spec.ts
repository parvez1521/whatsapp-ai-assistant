import { expect, test } from "@playwright/test";

const email = process.env.PHASE635_QA_EMAIL;
const password = process.env.PHASE635_QA_PASSWORD;
const workflowId = process.env.PHASE635_QA_WORKFLOW_ID;
const widths = [1440, 1024, 768, 390, 320];

test("workflow editor remains usable and contained across five widths", async ({ page }) => {
  test.setTimeout(90_000);
  test.skip(!email || !password || !workflowId, "Set the isolated Phase 6.3A.5.3 synthetic fixture credentials.");
  await page.goto("/sign-in");
  await page.getByRole("textbox", { name: "Email" }).fill(email!);
  await page.getByRole("textbox", { name: "Password" }).fill(password!);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("link", { name: "Automations" })).toBeVisible();
  await page.goto(`/automations/${workflowId}`);

  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const canvas = page.locator(".workflow-canvas-area:visible");
    const properties = page.locator(".workflow-properties:visible");
    const workflowNode = page.locator('.react-flow__node[aria-label="Workflow step: Answer from knowledge"]:visible');
    await expect(canvas).toBeVisible();
    await expect(properties).toBeVisible();
    await workflowNode.click();
    await expect(properties.getByText("Connect with keyboard")).toBeVisible();
    await expect(properties.getByText("Step name")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Publish", exact: true })).toBeVisible();

    const layout = await page.evaluate(() => ({
      viewport: window.innerWidth,
      document: document.documentElement.scrollWidth,
      editor: (() => { const rect = document.querySelector(".workflow-editor-shell")!.getBoundingClientRect(); return { left: rect.left, right: rect.right }; })(),
      properties: (() => { const rect = document.querySelector(".workflow-properties")!.getBoundingClientRect(); return { left: rect.left, right: rect.right }; })(),
      propertyScroll: (document.querySelector(".workflow-properties") as HTMLElement).scrollWidth,
      propertyClient: (document.querySelector(".workflow-properties") as HTMLElement).clientWidth,
      rightOverflow: [...document.querySelectorAll("body *")].map((element) => {
        const rect = element.getBoundingClientRect();
        return { tag: element.tagName, className: typeof element.className === "string" ? element.className : "", right: Math.round(rect.right), overflowX: getComputedStyle(element).overflowX };
      }).filter((item) => item.right > window.innerWidth + 1).sort((a, b) => b.right - a.right).slice(0, 6),
    }));
    expect(layout.document, `document overflow at ${width}px: ${JSON.stringify(layout.rightOverflow)}`).toBeLessThanOrEqual(width);
    expect(layout.editor.left, `editor begins outside viewport at ${width}px`).toBeGreaterThanOrEqual(0);
    expect(layout.editor.right, `editor extends outside viewport at ${width}px`).toBeLessThanOrEqual(width + 1);
    expect(layout.properties.right, `properties sidebar extends outside viewport at ${width}px`).toBeLessThanOrEqual(width + 1);
    expect(layout.propertyScroll, `properties content overflows at ${width}px`).toBeLessThanOrEqual(layout.propertyClient + 1);

    const destination = properties.getByLabel("Connection destination");
    const destinationRect = await destination.boundingBox();
    expect(destinationRect).not.toBeNull();
    expect(destinationRect!.x + destinationRect!.width).toBeLessThanOrEqual(width + 1);

    await page.getByRole("button", { name: "Publish", exact: true }).click();
    const dialog = page.getByRole("alertdialog", { name: "Publish this workflow?" });
    await expect(dialog).toBeVisible();
    const dialogRect = await dialog.boundingBox();
    expect(dialogRect).not.toBeNull();
    expect(dialogRect!.x).toBeGreaterThanOrEqual(0);
    expect(dialogRect!.y).toBeGreaterThanOrEqual(0);
    expect(dialogRect!.x + dialogRect!.width).toBeLessThanOrEqual(width + 1);
    expect(dialogRect!.y + dialogRect!.height).toBeLessThanOrEqual(900 + 1);
    if (width === 1024) await page.screenshot({ path: "docs/phase6-3a5-browser-qa/workflow-editor-1024-phase635.png", fullPage: true });
    await page.getByRole("button", { name: "Cancel" }).click();
    if (width === 1024) await page.screenshot({ path: "docs/phase6-3a5-browser-qa/workflow-editor-properties-1024-phase635.png", fullPage: true });
  }

  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});
