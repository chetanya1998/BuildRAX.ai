import { expect, test } from "@playwright/test";
import { briefs } from "../workload-prompts";
import { installGenerationJobFixture } from "./generation-job-fixture";

const prompt = "Build a multi-tenant support platform with queued background jobs.";

function deferResponse() {
  let release: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
}

test("describe, generate, save, and reload a validated architecture", async ({ page, isMobile }) => {
  const creation = deferResponse();
  const completion = deferResponse();
  await page.emulateMedia({ reducedMotion: isMobile ? "reduce" : "no-preference" });
  const tracker = await installGenerationJobFixture(page, { beforeCreation: creation.promise, beforeCompletion: completion.promise });

  await page.goto("/start");
  if (!isMobile) await page.getByRole("button", { name: "Use dark theme" }).click();
  await page.getByLabel("Architecture prompt").fill(prompt);
  await expect(page.getByLabel("Architecture prompt")).toHaveValue(prompt);
  await page.getByRole("button", { name: /generate architecture/i }).click();
  try {
    await expect(page).toHaveURL(/\/canvas\/generating\//);
    await expect(page.getByRole("heading", { name: "New architecture" })).toBeVisible();
    const activity = page.getByRole("region", { name: "Architecture design activity" });
    await expect(activity.getByRole("status")).toHaveText("Submitting your prompt…");
    for (const label of ["Senior Architect", "Principal Architect", "Software Engineer"]) {
      const cursorLabel = activity.getByText(label, { exact: true });
      await expect(cursorLabel).toBeVisible();
      const [cursor, activityBounds] = await Promise.all([cursorLabel.boundingBox(), activity.boundingBox()]);
      expect(cursor!.x).toBeGreaterThan(activityBounds!.x);
      expect(cursor!.x + cursor!.width).toBeLessThan(activityBounds!.x + activityBounds!.width);
    }
    creation.release();
    await expect(activity.getByRole("progressbar")).toHaveAttribute("value", "50");
    await expect(activity.locator("li[aria-current='step']")).toContainText("Design the system");
    const movingCursor = activity.locator("[data-cursor='designer'] > span");
    if (isMobile) await expect(movingCursor).toHaveCSS("animation-name", "none");
    else await expect(movingCursor).not.toHaveCSS("animation-name", "none");
    await page.reload();
    await expect(activity.getByRole("status")).toBeVisible();
    await expect.poll(() => tracker.statusReads).toBeGreaterThanOrEqual(2);
    expect(tracker.creationRequests).toBe(1);
  } finally {
    creation.release();
    completion.release();
  }
  await expect(page).toHaveURL(/\/draft\//, { timeout: 20_000 });
  expect(tracker.statusReads).toBeGreaterThanOrEqual(2);
  const diagram = tracker.result!.artifact.diagram;
  await expect(page).toHaveURL(new RegExp(`/draft/${diagram.id}$`));
  await expect(page.getByLabel("Diagram title")).toHaveValue(diagram.title);
  await expect(page.getByLabel("Browser recovery status")).toHaveText("Read only");
  await page.goBack();
  await expect(page.getByLabel("Architecture prompt")).toHaveValue(prompt);
  await page.goForward();
  await expect(page.getByLabel("Diagram title")).toHaveValue(diagram.title);

  await page.reload();
  await expect(page.getByLabel("Diagram title")).toHaveValue(diagram.title);
  const storedPrompt = await page.evaluate(async (id) => new Promise<string>((resolve, reject) => {
    const opened = indexedDB.open("buildrax-guest");
    opened.onerror = () => reject(opened.error);
    opened.onsuccess = () => {
      const db = opened.result;
      const read = db.transaction("drafts").objectStore("drafts").get(id);
      read.onerror = () => reject(read.error);
      read.onsuccess = () => { resolve(read.result.prompt); db.close(); };
    };
  }), diagram.id);
  expect(storedPrompt).toBe(prompt);

  await expect(page.getByLabel("Diagram title")).toHaveAttribute("readonly", "");
  await page.getByRole("button", { name: "Component design", exact: true }).click();
  await expect(page.getByRole("button", { name: "Component design", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Play preview" }).click();
  await expect(page.getByLabel("Architecture flow preview")).toBeVisible();
  await page.getByRole("button", { name: "High-level design", exact: true }).click();
  await expect(page.getByLabel("Architecture flow preview")).toBeVisible();
});

for (const [index, prompt] of briefs.entries()) {
  test("generates both read-only views for workload " + (index + 1), async ({ page }) => {
    const tracker = await installGenerationJobFixture(page);
    await page.goto("/start");
    await page.getByLabel("Architecture prompt").fill(prompt);
    await expect(page.getByLabel("Architecture prompt")).toHaveValue(prompt);
    await page.getByRole("button", { name: "Component design", exact: true }).click();
    await page.getByRole("button", { name: "Generate architecture" }).click();
    await expect(page.getByRole("button", { name: "Component design", exact: true })).toHaveAttribute("aria-pressed", "true", { timeout: 20000 });
    await expect(page.getByLabel("Diagram title")).toBeVisible({ timeout: 20000 });
    const count = tracker.result!.artifact.diagram.nodes.length;
    await expect(page.locator(".react-flow__node-semantic")).toHaveCount(count * 2);
    await expect(page.getByLabel("Diagram title")).toHaveAttribute("readonly", "");
    await page.getByRole("button", { name: "High-level design", exact: true }).click();
    await expect(page.locator(".react-flow__node-semantic")).toHaveCount(count);
    const notes = page.getByRole("button", { name: "Design notes" });
    await notes.click();
    await expect(page.getByLabel("Documentation workspace")).toContainText("Planning example");
    await notes.click();
    await page.getByRole("button", { name: "Play preview" }).click();
    await expect(page.getByLabel("Architecture flow preview")).toBeVisible();
  });
}
