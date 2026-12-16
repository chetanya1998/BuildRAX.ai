import { expect, test } from "@playwright/test";

async function selectCacheAside(page: import("@playwright/test").Page) {
  await page.goto("/system-design");
  await expect(page.getByRole("heading", { name: "System design patterns", exact: true })).toBeVisible();
  await expect(page.getByText("58 patterns", { exact: true })).toBeVisible();
  await page.getByRole("searchbox", { name: "Search by problem or name" }).fill("cache aside");
  await expect(page.getByText("1 pattern", { exact: true })).toBeVisible();
  await page.locator("#browse-patterns").getByRole("link", { name: /Cache-Aside/ }).click();
  await expect(page.getByRole("heading", { name: "Cache-Aside", exact: true })).toBeVisible();
}

test("clones a pattern into the selected draft and keeps canvas chat separate", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Blank canvas" }).click();
  const title = page.getByLabel("Diagram title");
  await title.fill("Clone destination");
  await title.press("Tab");
  await expect(page.getByLabel("Browser recovery status")).toContainText("Saved locally");
  await page.goto("/system-design/cache-aside");
  await page.getByRole("button", { name: "Clone to project", exact: true }).first().click();
  await page.getByRole("region", { name: "Choose a project" }).getByRole("link", { name: "Clone destination" }).click();
  const clone = page.getByRole("dialog", { name: "Add Cache-Aside" });
  await clone.getByRole("button", { name: "Add to canvas" }).click();
  await expect(title).toHaveValue("Clone destination");
  await expect(page.locator(".react-flow__node-semantic")).toHaveCount(4);
  await page.getByRole("button", { name: "Projects", exact: true }).click();
  const projects = page.getByRole("complementary", { name: "Canvas projects" });
  await expect(projects.getByRole("button", { name: "Clone destination" })).toHaveAttribute("aria-current", "page");
  await projects.getByRole("button", { name: "Collapse projects" }).click();
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByRole("button", { name: "Ask AI", exact: true }).click();
  const chat = page.getByRole("complementary", { name: "Canvas AI chat" });
  await expect(chat.getByRole("textbox", { name: "AI architecture change" })).toBeEditable();
});

test("browses a pattern, follows its failure output and opens a read-only guest canvas", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "System design patterns" })).toBeVisible();
  await selectCacheAside(page);
  await page.getByRole("button", { name: "When something goes wrong" }).click();
  await expect(page.getByText("This step returns Cache unavailable", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByText("This step returns Product 42, Ceramic mug", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByText("The product still loads. The database handles the extra work.", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Open on canvas" }).click();
  await expect(page).toHaveURL(/\/draft\/[a-f0-9-]+\?preview=1$/, { timeout: 15_000 });
  await expect(page.getByLabel("Diagram title")).toHaveValue("Cache-Aside", { timeout: 15_000 });
  const preview = page.getByRole("complementary", { name: "Architecture flow preview" });
  await preview.getByLabel("Workflow", {exact:true}).selectOption({ label: "Keep serving when the cache is down" });
  await expect(preview.getByText("Cache unavailable", { exact: true })).toBeVisible();
  await preview.getByRole("button", { name: "Next step" }).click();
  await expect(preview.getByText("Product 42, Ceramic mug", { exact: true })).toBeVisible();
});

test("inserts a library pattern into an existing draft and includes its source in Handoff", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Blank canvas" }).click();
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByRole("button", { name: "Add a design pattern" }).click();
  const insert = page.getByRole("complementary", { name: "Add a system design pattern" });
  await insert.getByRole("searchbox").fill("stop charging twice");
  await insert.getByRole("button", { name: "Idempotent Receiver" }).click();
  await expect(insert.getByText("Connections this adds")).toBeVisible();
  await insert.getByRole("button", { name: "Add to canvas" }).click();
  await expect(page.getByText("Idempotent Receiver added to the canvas.")).toBeVisible();
  await expect(page.getByText("Billing service", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Handoff", exact: true }).click();
  const handoff = page.getByRole("complementary", { name: "Handoff to coding agent" });
  await handoff.getByText("Connect a coding agent").click();
  const downloaded = page.waitForEvent("download");
  await handoff.getByRole("button", { name: "Download MCP server" }).click();
  const stream = await (await downloaded).createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  expect(Buffer.concat(chunks).toString()).toContain("https://www.enterpriseintegrationpatterns.com/patterns/messaging/IdempotentReceiver.html");
});

test("switches between read-only design levels and preserves both views", async ({ page }) => {
  await page.goto("/system-design/cache-aside");
  await expect(page.getByRole("heading", { name: "High-level design" })).toBeVisible();
  await page.getByRole("button", { name: "Open component canvas" }).click();
  const views = page.getByRole("group", { name: "Architecture view" });
  await expect(views.getByRole("button", { name: "Component design" })).toHaveAttribute("aria-pressed", "true", { timeout: 15_000 });
  const detailed = page.locator(".react-flow__node-semantic");
  await expect(detailed).toHaveCount(8);
  await expect(detailed.getByText("Keyspace and expiry", { exact: true })).toBeVisible();
  const title=await page.getByLabel("Diagram title").inputValue();
  await expect(page.getByLabel("Diagram title")).toHaveAttribute("readonly", "");
  await views.getByRole("button", { name: "High-level design" }).click();
  await expect(page.getByLabel("Diagram title")).toHaveValue("Cache-Aside");
  await expect(detailed).toHaveCount(4);
  await views.getByRole("button", { name: "Component design" }).click();
  await expect(page.getByLabel("Diagram title")).toHaveValue(title);
  await page.getByRole("button", { name: "Play preview" }).click();
  const preview = page.getByRole("complementary", { name: "Architecture flow preview" });
  const internal = preview.getByRole("option", { name: /Fast copy → Keyspace and expiry/ }).first();
  await preview.getByLabel("Jump to step").selectOption(await internal.getAttribute("value") ?? "");
  await expect(preview.getByRole("region", { name: "Current step" })).toContainText("expire temporary values");
});
