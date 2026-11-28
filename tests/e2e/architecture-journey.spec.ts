import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("scrolls to the template selected on the home page", async ({ page }) => {
  await page.goto("/");
  await page.locator('a[href="/templates#event-driven"]').click();
  await expect(page).toHaveURL(/\/templates#event-driven$/);
  await expect(page.locator("#event-driven")).toBeInViewport();
});

test("keeps the header focused and opens MCP from the landing workflow", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  const navigation = page.getByRole("navigation", { name: mobile ? "Mobile navigation" : "Primary", exact: true });
  const openMenu = async () => { if (mobile) await page.getByRole("button", { name: "Open navigation" }).click(); };

  if (!mobile) await page.setViewportSize({ width: 1121, height: 820 });
  await page.goto("/case-studies");
  await openMenu();
  await expect(navigation.getByRole("link")).toHaveText(["Home", "How it works", "Templates", "Case studies", "Pricing"]);
  await navigation.getByRole("link", { name: "Pricing", exact: true }).click();
  await expect(page).toHaveURL(/\/#pricing$/);
  await expect(page.getByRole("region", { name: "Pricing" }).getByText("100 AI architecture generations per month")).toBeVisible();

  await openMenu();
  await navigation.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("button", { name: "Try an example" })).toBeEnabled();
  await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
  if (!mobile) {
    const workflow = page.getByRole("region", { name: "From prompt to implementation" });
    const steps = await workflow.getByRole("article").first().locator("..").boundingBox();
    const example = await workflow.getByRole("figure").boundingBox();
    expect(Math.abs(steps!.y - example!.y)).toBeLessThan(2);
    expect(Math.abs(steps!.height - example!.height)).toBeLessThan(2);
  }
  await openMenu();
  await expect(navigation.getByRole("link", { name: "Home", exact: true })).toHaveAttribute("aria-current", "page");
  if (mobile) await page.getByRole("button", { name: "Close navigation" }).click();
  await expect(page.getByRole("region", { name: "You control your architecture" })).toBeVisible();
  await page.getByRole("link", { name: "See the MCP setup", exact: true }).click();
  await expect(page).toHaveURL(/\/#mcp-connector$/);
  const connector = page.getByRole("region", { name: "MCP Connector" });
  await expect(connector.getByRole("heading", { name: "MCP Connector" })).toBeInViewport();
  await expect(connector.getByRole("list", { name: "Supported coding agents" }).getByRole("listitem")).toHaveCount(4);
  await connector.getByRole("button", { name: "Open example canvas" }).click();
  await expect(page.getByLabel("Diagram title")).toHaveValue("Event-driven system", { timeout: 15_000 });
  await page.getByRole("button", { name: "Handoff" }).click();
  await expect(page.getByText("Connect a coding agent", { exact: true })).toBeVisible();
});

test("connects a coding agent from Handoff with a real MCP snapshot", async ({ page }) => {
  await page.goto("/case-studies/notion");
  await page.getByRole("button", { name: "Open full architecture" }).click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  await page.getByRole("button", { name: "Handoff" }).click();
  const handoff = page.getByRole("complementary", { name: "Handoff to coding agent" });
  await handoff.getByText("Connect a coding agent", { exact: true }).click();
  const clients = handoff.getByLabel("Coding agent");
  const setup = handoff.getByLabel("MCP setup");
  await expect(setup).toContainText("claude mcp add");
  await clients.selectOption("codex");
  await expect(setup).toContainText("codex mcp add");
  await clients.selectOption("antigravity");
  await expect(handoff.getByRole("button", { name: "Copy configuration" })).toBeDisabled();
  await handoff.getByLabel("Downloaded file path").fill("/workspace/my design.mjs");
  await expect(setup).toContainText("mcpServers");
  await clients.selectOption("opencode");
  await expect(setup).toContainText('"type": "local"');
  await expect(setup).toContainText("/workspace/my design.mjs");

  const downloading = page.waitForEvent("download");
  await handoff.getByRole("button", { name: "Download MCP server" }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^buildrax-[a-z0-9]+-v1-mcp\.mjs$/);
  const script = await readFile(await download.path(), "utf8");
  expect(script).toContain("get_architecture");
  expect(script).toContain("Notion case study");
  expect(script).toContain("Work offline and reconnect");
});

test("light and dark themes update diagram previews and information panels", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const demo = page.getByLabel(/The patient portal calls the Booking API/);
  await expect(demo).toHaveCSS("background-color", "rgb(237, 242, 235)");
  const toggle = page.getByRole("button", { name: "Use dark theme" });
  await toggle.click();
  await expect(demo).toHaveCSS("background-color", "rgb(25, 36, 30)");
  await page.getByRole("button", { name: "Use light theme" }).click();

  await page.goto("/templates");
  await expect(page.getByRole("group", { name: "Sample architecture flow" }).first()).toHaveCSS("background-color", "rgb(237, 242, 235)");
  await page.goto("/case-studies/notion");
  await expect(page.getByRole("region", { name: "System overview" }).getByRole("figure")).toHaveCSS("background-color", "rgb(237, 242, 235)");
  await page.goto("/how-it-works");
  await expect(page.getByRole("complementary", { name: "Example architecture workflow" })).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.goto("/security");
  await expect(page.getByRole("complementary", { name: "Project access example" })).toHaveCSS("background-color", "rgb(255, 255, 255)");
});
