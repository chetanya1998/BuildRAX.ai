import { expect, test } from "@playwright/test";

test("opens the case study library from landing and launches the full Uber architecture", async ({ page }, testInfo) => {
  await page.goto("/");
  const featured = page.getByRole("region", { name: "Product architecture case studies" });
  await expect(featured.getByRole("article")).toHaveCount(4);
  await expect(featured.getByRole("heading", { name: "Zomato" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try an example" })).toBeEnabled();
  const documentStart = await page.evaluate(() => performance.timeOrigin);
  if (testInfo.project.name === "mobile") await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("navigation", { name: testInfo.project.name === "mobile" ? "Mobile navigation" : "Primary", exact: true })
    .getByRole("link", { name: "Case studies", exact: true }).click();
  await expect(page).toHaveURL(/\/case-studies$/);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(documentStart);
  await expect(page.getByRole("main").getByRole("article")).toHaveCount(20);
  await page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Uber", exact: true }) }).getByRole("link").click();
  await expect(page.getByRole("heading", { name: "Uber architecture" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Uber Engineering · Fulfillment platform" })).toBeVisible();
  await page.getByRole("button", { name: "Open full architecture" }).click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  await expect(page.getByLabel("Diagram title")).toHaveValue("Uber reference architecture", { timeout: 15_000 });
  await expect(page.locator(".react-flow__node-semantic")).toHaveCount(12);
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByRole("button", { name: "Documentation", exact: true }).click();
  const notes = page.getByLabel("Documentation workspace");
  await expect(notes.getByRole("heading", { name: "Uber case study" })).toBeVisible();
  await expect(notes.getByRole("heading", { name: "Charge and issue a receipt" })).toBeVisible();
});

test("opens only the Dropbox recovery flow in its feature canvas", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/case-studies/dropbox");
  const feature = page.getByRole("article", { name: "Recover an older version" });
  await expect(feature.getByText("The restored version becomes available and can sync to other devices.")).toBeVisible();
  await feature.getByRole("button", { name: "Open feature canvas" }).click();
  await expect(page.getByLabel("Diagram title")).toHaveValue("Dropbox · Recover an older version", { timeout: 15_000 });
  await expect(page.locator(".react-flow__node-semantic")).toHaveCount(5);
  await page.getByRole("button", { name: "Play preview" }).click();
  const preview = page.getByRole("complementary", { name: "Architecture flow preview" });
  await preview.getByRole("button", { name: "Next step" }).click();
  await preview.getByRole("button", { name: "Next step" }).click();
  await expect(preview.getByText("Request a version restore", { exact: true })).toBeVisible();
  await preview.getByLabel("Jump to step").selectOption({ label: "Walkthrough results" });
  await expect(preview.getByRole("region", { name: "Walkthrough results" })).toContainText("The restored version becomes available and can sync to other devices.");
});

test("launches the Notion walkthrough, lets the panel float, and offers an ordered feature path", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/case-studies/notion");
  await page.getByRole("button", { name: "Play walkthrough", exact: true }).click();
  await expect(page).toHaveURL(/\/draft\/.*\?preview=1$/, { timeout: 15_000 });
  const preview = page.getByRole("complementary", { name: "Architecture flow preview" });
  const overview = preview.getByRole("region", { name: "System overview" });
  await expect(overview.getByRole("heading", { name: "Notion reference architecture" })).toBeVisible();
  const canvas = page.locator(".react-flow");
  const docked = await canvas.boundingBox();
  await preview.getByRole("button", { name: "Undock walkthrough" }).click();
  await expect(preview).toHaveAttribute("data-floating", "true");
  await expect.poll(async () => {
    const floating = await canvas.boundingBox();
    return (floating?.width ?? 0) * (floating?.height ?? 0);
  }).toBeGreaterThan((docked?.width ?? 0) * (docked?.height ?? 0));
  const panelTop = (await preview.boundingBox())?.y ?? 0;
  await preview.getByRole("button", { name: "Move walkthrough panel" }).press("ArrowUp");
  await expect.poll(async () => (await preview.boundingBox())?.y ?? 0).toBeLessThan(panelTop);
  await overview.getByRole("button", { name: "Work offline and reconnect" }).click();
  await expect(preview.getByRole("region", { name: "Current step" })).toContainText("Work offline and reconnect");
  await preview.getByRole("button", { name: "Next step" }).click();
  await expect(preview.getByRole("region", { name: "Current step" })).toContainText("Keep a local edit");
  await preview.getByRole("button", { name: "Fit whole diagram" }).click();
  await expect(preview.getByRole("button", { name: "Focus on step" })).toBeVisible();
  await preview.getByRole("button", { name: "Dock walkthrough" }).click();
  await expect(preview).toHaveAttribute("data-floating", "false");
  await expect(preview.getByRole("status")).toHaveText("Step 2 of 5");
});
