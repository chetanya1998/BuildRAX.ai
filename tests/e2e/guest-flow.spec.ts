import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { nodeCatalog } from "../../src/lib/domain/catalog";
import { openCanvasMenu } from "./canvas-actions";
import { generateAndOpen, installGenerationJobFixture } from "./generation-job-fixture";

test.beforeEach(async ({ page }) => { await installGenerationJobFixture(page); });

test("auto layout preserves manually nudged positions through undo and reload", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Full canvas authoring is desktop-only.");
  await page.goto("/start?template=multi-tenant-saas");
  await generateAndOpen(page);
  const service = page.locator('[data-id="saas-service"]');
  await service.click();
  const original = await service.evaluate((element) => (element as HTMLElement).style.transform);
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(() => service.evaluate((element) => (element as HTMLElement).style.transform)).not.toBe(original);
  const manual = await service.evaluate((element) => (element as HTMLElement).style.transform);
  await (await openCanvasMenu(page, "Tools")).getByRole("button", { name: "Auto layout", exact: true }).click();
  await expect(page.getByText("Layout updated. Manually positioned components were preserved.", { exact: true })).toBeVisible();
  expect(await service.evaluate((element) => (element as HTMLElement).style.transform)).toBe(manual);
  await (await openCanvasMenu(page, "Edit")).getByRole("button", { name: "Undo", exact: true }).click();
  expect(await service.evaluate((element) => (element as HTMLElement).style.transform)).toBe(manual);
  await (await openCanvasMenu(page, "Edit")).getByRole("button", { name: "Undo", exact: true }).click();
  await expect.poll(() => service.evaluate((element) => (element as HTMLElement).style.transform)).toBe(original);
  await (await openCanvasMenu(page, "Edit")).getByRole("button", { name: "Redo", exact: true }).click();
  await expect.poll(() => service.evaluate((element) => (element as HTMLElement).style.transform)).toBe(manual);
  // Recovery is debounced; let the existing writer finish before reopening.
  await page.waitForTimeout(1500);
  await page.reload();
  await expect(service).toBeVisible();
  await (await openCanvasMenu(page, "Tools")).getByRole("button", { name: "Auto layout", exact: true }).click();
  await expect(page.getByText("Layout updated. Manually positioned components were preserved.", { exact: true })).toBeVisible();
  expect(await service.evaluate((element) => (element as HTMLElement).style.transform)).toBe(manual);
});

test("the single prompt survives browsing Templates and visiting Sandbox", async ({ page }) => {
  await page.goto("/start");
  await expect(page).toHaveURL(/\/#design$/);
  await expect(page.getByRole("heading", { name: "Design the system. Then build it." })).toBeVisible();
  const prompt = page.getByRole("textbox", { name: "Architecture prompt" });
  await prompt.fill("Design a tenant-aware support platform.");
  await page.getByRole("link", { name: "Browse templates", exact: true }).click();
  await expect(page.getByRole("heading", { name: "System design templates" })).toBeVisible();
  await page.getByLabel("View assumptions for Multi-tenant SaaS").click();
  const template = page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Multi-tenant SaaS" }) });
  await expect(template.getByText("Assumptions", { exact: true })).toBeVisible();
  await page.goto("/sandbox");
  await expect(prompt).toHaveCount(0);
  await page.getByRole("link", { name: "Design your own system" }).click();
  await expect(prompt).toHaveCount(1);
  await expect(prompt).toHaveValue("Design a tenant-aware support platform.");
  await expect(page.getByRole("button", { name: "Blank canvas" })).toBeEnabled();
});

test("template handoff downloads the guest architecture without a server request", async ({ page }) => {
  await page.route("**/api/v1/ai/documentation", (route) => route.abort());
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  await page.getByRole("button", { name: "Handoff", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download brief" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("multi-tenant-saas.v1.md");
  const markdown = await readFile(await file.path(), "utf8");
  expect(markdown).toContain("## Component responsibilities");
  expect(markdown).toContain("Tenant service");
});

test("a template can create a recoverable guest canvas", async ({ page }) => {
  await page.goto("/start?template=multi-tenant-saas");
  const generateButton = page.getByRole("button", { name: /open template canvas/i });
  await expect(generateButton).toBeEnabled();
  await generateButton.click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  await expect(page.getByLabel("Canvas tools")).toBeVisible();
  await expect(page.getByText("Tenant service")).toBeVisible();
  await expect(page.locator(".react-flow__node-semantic")).toHaveCount(15);
  const file = page.getByRole("button", { name: "File", exact: true });
  await file.focus();
  await file.press("Enter");
  await expect(page.getByRole("link", { name: "Projects", exact: true })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(file).toBeFocused();
  await expect(page.getByRole("link", { name: "Projects", exact: true })).toHaveCount(0);
});

test("template library opens a populated canvas directly", async ({ page }) => {
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  await expect(page.getByText("Tenant service")).toBeVisible();
});

test("the desktop editor selects without disrupting the canvas and edits a semantic label inline", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Mobile intentionally does not expose the full drawing inspector.");
  await page.goto("/start?template=multi-tenant-saas");
  await page.getByRole("button", { name: /open template canvas/i }).click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  await expect(page.getByText("Inspector", { exact: true })).toHaveCount(0);
  await page.getByText("Tenant service", { exact: true }).click();
  await expect(page.getByText("Inspector", { exact: true })).toHaveCount(0);
  await page.getByText("Tenant service", { exact: true }).dblclick();
  const name = page.getByLabel("Component name");
  await expect(name).toBeVisible();
  await name.fill("Tenant API");
  await name.press("Enter");
  await expect(page.getByText("Tenant API", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bring to front" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send to back" })).toBeVisible();
});

test("desktop canvas tools draw a drag-sized primitive", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Drawing remains desktop-only in the MVP.");
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  await page.getByRole("button", { name: /Rectangle \(R\)/i }).click();
  const pane = page.locator(".react-flow__pane");
  const box = await pane.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  const before = await page.locator(".react-flow__node-primitive").count();
  await page.mouse.move(box.x + 360, box.y + 360);
  await page.mouse.down();
  await page.mouse.move(box.x + 560, box.y + 470);
  await page.mouse.up();
  await expect(page.locator(".react-flow__node-primitive")).toHaveCount(before + 1);
});

test("desktop canvas exposes the streamlined shape toolkit and keeps freehand available", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Drawing remains desktop-only in the MVP.");
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });

  await expect(page.getByRole("button", { name: /Ellipse/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Circle \(O\)/i })).toBeVisible();
  await page.getByRole("button", { name: /Freehand \(P\)/i }).click();
  await expect(page.getByRole("button", { name: /Freehand \(P\)/i })).toBeVisible();
  await expect(page.locator(".react-flow__pane")).toHaveCSS("cursor", "crosshair");
});

test("canvas interaction state keeps tools exclusive and keyboard input scoped", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Desktop owns the complete tool and shortcut set.");
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });

  const pointer = page.getByRole("button", { name: "Pointer / select" });
  const freehand = page.getByRole("button", { name: /Freehand \(P\)/i });
  const eraser = page.getByRole("button", { name: /Eraser \(X\)/i });

  await freehand.click();
  await expect(freehand).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Drag to draw freehand ink. Escape returns to selection.")).toBeVisible();

  await eraser.click();
  await expect(eraser).toHaveAttribute("aria-pressed", "true");
  await expect(freehand).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("Escape");
  await expect(pointer).toHaveAttribute("aria-pressed", "true");

  await page.keyboard.press("Control+K");
  await expect(page.getByRole("complementary", { name: "Explore architecture" })).toBeVisible();
  await page.getByLabel("Search architecture").fill("x");
  await expect(page.getByLabel("Search architecture")).toHaveValue("x");
  await (await openCanvasMenu(page, "View")).getByRole("button", { name: "Exit Explore", exact: true }).click();
  await page.keyboard.press("n");
  const palette = page.getByRole("complementary", { name: "Semantic components" });
  await expect(palette).toBeVisible();
  await expect(page.getByRole("textbox", { name: "AI architecture change" })).toHaveCount(0);

  const search = page.getByLabel("Search semantic components");
  await search.fill("x");
  await expect(search).toHaveValue("x");
  await expect(pointer).toHaveAttribute("aria-pressed", "true");
  await search.fill("");
  await palette.getByRole("button", { name: /Place .* on canvas/i }).first().click();
  await expect(page.getByText(/Click the canvas to place .* Escape cancels\./i)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pointer).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Canvas action cancelled.")).toBeVisible();
});

test("a multiline sticky note can be placed, edited, and recovered", async ({ page }, testInfo) => {
  const mobile = testInfo.project.name === "mobile";
  await page.goto("/#design");
  await page.getByRole("button", { name: "Blank canvas" }).click();
  await expect(page).toHaveURL(/\/draft\//);

  const tool = page.getByRole("button", { name: "Sticky note (K)", exact: true });
  if (mobile) await tool.tap();
  else await tool.click();
  const pane = page.locator(".react-flow__pane");
  await expect(pane).toHaveCSS("cursor", "crosshair");
  const position = { x: 90, y: 170 };
  if (mobile) await pane.tap({ position });
  else await pane.click({ position });

  const editor = page.getByRole("textbox", { name: "Sticky note text" });
  const note = page.locator(".react-flow__node-primitive");
  const content = "Retry if latency > 500 ms\nRecord the timeout.";
  await expect(editor).toBeFocused();
  await editor.fill(content);
  if (mobile) await pane.tap({ position: { x: 90, y: 380 } });
  else await editor.press("Control+Enter");
  await expect(editor).toHaveCount(0);
  await expect(note).toContainText("Record the timeout.");

  if (!mobile) {
    await page.keyboard.press("Control+z");
    await expect(note).toHaveText("Double-click to write…");
    await page.keyboard.press("Control+Shift+z");
    await expect(note).toContainText("Record the timeout.");

    const initial = (await note.boundingBox())!;
    await page.mouse.move(initial.x + 30, initial.y + 18);
    await page.mouse.down();
    await page.mouse.move(initial.x + 100, initial.y + 48, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await note.boundingBox())?.x).toBeGreaterThan(initial.x + 50);

    const handle = note.locator(".react-flow__resize-control.handle.bottom.right");
    await expect(handle).toBeVisible();
    const corner = (await handle.boundingBox())!;
    const x = corner.x + corner.width / 2;
    const y = corner.y + corner.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 48, y + 22, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await note.boundingBox())?.width).toBeGreaterThan(initial.width + 30);
  }

  await expect(page.getByLabel("Browser recovery status")).toHaveText("Saved locally");
  await page.reload();
  await expect(note).toContainText("Retry if latency > 500 ms");
  if (mobile) {
    await note.tap();
    await page.getByRole("button", { name: "Edit", exact: true }).tap();
    await page.getByRole("button", { name: "Edit sticky note", exact: true }).tap();
  } else {
    await note.dblclick();
  }
  await expect(editor).toHaveValue(content);
  await editor.fill("Discard this edit");
  await editor.press("Escape");
  await expect(note).toContainText("Record the timeout.");
});

test("freehand captures a continuous smooth stroke across its live preview", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Drawing remains desktop-only in the MVP.");
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  const primitives = page.locator(".react-flow__node-primitive");
  const countBefore = await primitives.count();
  await page.getByRole("button", { name: /Freehand \(P\)/i }).click();
  const pane = page.locator(".react-flow__pane");
  const box = await pane.boundingBox();
  expect(box).not.toBeNull();
  if (!box) return;
  const center = await page.evaluate(({ x, y, width, height }) => {
    for (let row = 2; row < 9; row += 1) {
      for (let column = 2; column < 10; column += 1) {
        const clientX = x + column / 11 * width;
        const clientY = y + row / 10 * height;
        const target = document.elementFromPoint(clientX, clientY);
        if (target?.closest(".react-flow__pane") && !target.closest(".react-flow__node, .react-flow__edge")) return { x: clientX, y: clientY };
      }
    }
    return { x: x + width * .75, y: y + height * .75 };
  }, box);
  const radius = 32;
  await page.mouse.move(center.x + radius, center.y);
  await page.mouse.down();
  for (let step = 1; step <= 40; step += 1) {
    const angle = step / 40 * Math.PI * 2;
    await page.mouse.move(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius);
  }
  await expect(primitives).toHaveCount(countBefore);
  await expect(page.getByLabel("Freehand preview").locator("path")).toHaveAttribute("d", / C /);
  await page.mouse.up();
  await expect(primitives).toHaveCount(countBefore + 1);
  const stroke = page.locator('.react-flow__node-primitive [aria-label="Freehand drawing"] path').last();
  await expect(stroke).toBeVisible();
  await expect.poll(async () => ((await stroke.getAttribute("d"))?.match(/ C /g) ?? []).length).toBeGreaterThan(12);
  await (await openCanvasMenu(page, "Edit")).getByRole("button", { name: "Undo", exact: true }).click();
  await expect(primitives).toHaveCount(countBefore);
  await (await openCanvasMenu(page, "Edit")).getByRole("button", { name: "Redo", exact: true }).click();
  await expect(primitives).toHaveCount(countBefore + 1);
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  await page.mouse.move(center.x + 60, center.y + 30, { steps: 10 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(primitives).toHaveCount(countBefore + 1);
  await expect(page.getByLabel("Browser recovery status")).toContainText("Saved locally");
  await page.reload();
  await expect(primitives).toHaveCount(countBefore + 1);
});

test("documentation supports markdown writing, slash inserts, and a live canvas embed", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "The full document workspace is desktop-first.");
  await page.goto("/start?template=multi-tenant-saas");
  await page.getByRole("button", { name: /open template canvas/i }).click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });

  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByRole("button", { name: "Documentation", exact: true }).click();
  await expect(page.getByLabel("Documentation workspace")).toBeVisible();
  await page.getByRole("button", { name: "Write" }).click();
  const editor = page.getByLabel("Documentation editor");
  await expect(editor).toBeVisible();
  await editor.fill("# Working agreement\n\n/");
  await expect(page.getByRole("menu", { name: "Slash commands" })).toBeVisible();
  await page.getByRole("menuitem", { name: /\/table/i }).click();
  await expect(editor).toHaveValue(/\| Column \| Value \|/);
  await page.getByRole("button", { name: "Embed live canvas" }).click();
  await page.getByRole("button", { name: "Insert Mermaid diagram" }).click();
  await page.getByRole("button", { name: "Read" }).click();
  await expect(page.getByText("Live canvas", { exact: true })).toBeVisible();
  await expect(page.getByText(/stays in sync/i)).toBeVisible();
  const documentWorkspace = page.getByLabel("Documentation workspace");
  await expect(documentWorkspace.getByLabel("Rendered Mermaid diagram")).toBeVisible();
  await expect(documentWorkspace.locator('[class*="mermaidRendered"] svg')).toBeVisible();
});

test("documentation controls expose tooltips and perform their editing actions", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "The full document workspace is desktop-first.");
  await page.goto("/start?template=multi-tenant-saas");
  await page.getByRole("button", { name: /open template canvas/i }).click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  await page.getByText("Tenant service", { exact: true }).click();
  await page.getByRole("button", { name: "Tools", exact: true }).click();
  await page.getByRole("button", { name: "Documentation", exact: true }).click();
  const workspace = page.getByLabel("Documentation workspace");
  await expect(workspace).toBeVisible();
  await workspace.getByRole("button", { name: "Write document", exact: true }).click();
  const editor = workspace.getByLabel("Documentation editor");
  await editor.fill("# Control test\n\n");
  await editor.evaluate((element: HTMLTextAreaElement) => element.setSelectionRange(element.value.length, element.value.length));

  const actions = workspace.getByRole("toolbar", { name: "Markdown insert tools" }).locator("button");
  await expect(actions).toHaveCount(16);
  for (const action of await actions.all()) {
    await expect(action).toHaveAttribute("data-tooltip", /\S+/);
  }

  for (const name of ["Heading", "Bold", "Italic", "Quote", "Bulleted list", "Numbered list", "Task list", "Insert table", "Add table row", "Add table column", "Code block", "Divider", "Embed live canvas", "Insert Mermaid diagram", "Link selected canvas node"] as const) {
    await workspace.getByRole("button", { name }).click();
  }
  await workspace.locator('input[type="file"][accept*="image/png"]').setInputFiles({ name: "diagram-note.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgo=", "base64") });
  await expect(editor).toHaveValue(/## Heading/);
  await expect(editor).toHaveValue(/\*\*_bold text_\*\*/);
  await expect(editor).toHaveValue(/\| Column \| Value \| Column \|/);
  await expect(editor).toHaveValue(/```typescript/);
  await expect(editor).toHaveValue(/:::buildrax-canvas/);
  await expect(editor).toHaveValue(/```mermaid/);
  await expect(editor).toHaveValue(/:::buildrax-node/);
  await expect(editor).toHaveValue(/data:image\/png;base64/);

  await workspace.getByRole("button", { name: "Read document", exact: true }).click();
  await expect(workspace.getByText("Control test", { exact: true })).toBeVisible();
  await workspace.getByRole("button", { name: "Split document and canvas view", exact: true }).click();
  await expect(workspace).toBeVisible();
  await workspace.getByRole("button", { name: "Document view", exact: true }).click();
  await expect(workspace).toBeVisible();

  const download = page.waitForEvent("download");
  await workspace.getByRole("button", { name: "Export Markdown" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.md$/);
  await workspace.getByRole("button", { name: "Copy documentation" }).click();
  await expect(page.getByRole("status").filter({ hasText: /Documentation copied|Copy is unavailable/ })).toBeVisible();
});

test("desktop canvas places a component at a chosen point and edits its label inline", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Desktop owns component placement and inline canvas editing in the MVP.");
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });

  const nodes = page.locator(".react-flow__nodes > *");
  await expect(nodes).toHaveCount(15);
  const before = await nodes.count();
  await page.getByLabel("Open semantic components").click();
  await page.getByRole("button", { name: "Place Web Browser on canvas" }).click();
  await expect(page.getByRole("status")).toContainText("Click the canvas to place Web Browser.");

  const pane = page.locator(".react-flow__pane");
  const paneBox = await pane.boundingBox();
  expect(paneBox).not.toBeNull();
  if (!paneBox) return;
  const emptyPoint = await page.evaluate(({ x, y, width, height }) => {
    for (let row = 1; row < 8; row += 1) {
      for (let column = 1; column < 10; column += 1) {
        const clientX = x + (column / 10) * width;
        const clientY = y + (row / 9) * height;
        const target = document.elementFromPoint(clientX, clientY);
        if (target?.closest(".react-flow__pane") && !target.closest(".react-flow__node, .react-flow__edge, button, aside")) return { x: clientX, y: clientY };
      }
    }
    return { x: x + width / 2, y: y + height / 2 };
  }, paneBox);
  await page.mouse.click(emptyPoint.x, emptyPoint.y);
  await expect(nodes).toHaveCount(before + 1);

  const added = page.locator(".react-flow__node-semantic").last();
  await added.dblclick();
  const name = page.getByLabel("Component name");
  await expect(name).toBeVisible();
  await name.fill("Public web client");
  await name.press("Enter");
  await expect(page.getByText("Public web client", { exact: true })).toBeVisible();
});

test("components command palette filters, handles empty results, and supports keyboard placement", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "The compact mobile drawer is covered by visual review; keyboard placement is desktop-first.");
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });

  await page.getByLabel("Open semantic components").click();
  const palette = page.getByRole("complementary", { name: "Semantic components" });
  await expect(palette).toBeVisible();
  await expect(palette.getByText(`${nodeCatalog.length} available`, { exact: true })).toBeVisible();
  await palette.getByRole("button", { name: /Filter Data components/i }).click();
  await expect(palette.getByText("Vector Database", { exact: true })).toBeVisible();
  await expect(palette.getByText("Web Browser", { exact: true })).toHaveCount(0);

  const search = palette.getByLabel("Search semantic components");
  await search.fill("no-such-component");
  await expect(palette.getByText("No components found")).toBeVisible();
  await palette.getByRole("button", { name: "Reset results" }).click();
  await search.fill("hosted llm");
  await expect(palette.getByLabel("Hosted LLM Figma SVG icon")).toBeVisible();
  await search.fill("web browser");
  await expect(palette.getByLabel("Web Browser open-source icon")).toBeVisible();
  await search.fill("DLQ");
  await expect(palette.getByLabel("Dead-Letter Queue open-source icon")).toBeVisible();
  await search.press("Enter");
  await expect(page.getByRole("status")).toContainText("Click the canvas to place Dead-Letter Queue.");
  await page.locator(".react-flow__pane").click({ position: { x: 85, y: 105 } });
  const addedQueue = page.locator(".react-flow__node-semantic").filter({
    has: page.getByLabel("Connect into Dead-Letter Queue", { exact: true }),
  });
  await expect(addedQueue).toBeVisible();
  const draftId = new URL(page.url()).pathname.split("/").at(-1);
  await expect.poll(() => page.evaluate((id) => new Promise<boolean>((resolve, reject) => {
    const open = indexedDB.open("buildrax-guest");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const database = open.result;
      const get = database.transaction("drafts").objectStore("drafts").get(id!);
      get.onsuccess = () => { resolve(get.result?.diagram.nodes.some((node: { semanticType: string }) => node.semanticType === "dead-letter-queue") ?? false); database.close(); };
      get.onerror = () => { reject(get.error); database.close(); };
    };
  }), draftId)).toBe(true);
  await page.reload();
  await expect(addedQueue).toBeVisible();
});

test("components palette preserves the component drag payload contract", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Direct drag-to-place is a desktop canvas interaction.");
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  const nodes = page.locator(".react-flow__nodes > *");
  await expect(nodes).toHaveCount(15);
  const before = await nodes.count();
  await page.getByLabel("Open semantic components").click();
  const palette = page.getByRole("complementary", { name: "Semantic components" });
  await palette.locator('[data-component="browser"]').evaluate((row) => {
    const pane = document.querySelector(".react-flow__pane");
    if (!pane) throw new Error("Canvas pane is unavailable");
    const dataTransfer = new DataTransfer();
    row.dispatchEvent(new DragEvent("dragstart", { bubbles: true, dataTransfer }));
    pane.dispatchEvent(new DragEvent("dragover", { bubbles: true, cancelable: true, dataTransfer, clientX: 620, clientY: 360 }));
    pane.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer, clientX: 620, clientY: 360 }));
  });
  await expect(nodes).toHaveCount(before + 1);
});

test("components palette can detach and dock without exposing ellipse controls", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Detached palettes are a desktop affordance.");
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  await page.getByLabel("Open semantic components").click();
  const palette = page.getByRole("complementary", { name: "Semantic components" });
  await palette.getByRole("button", { name: "Detach components" }).click();
  await expect(palette).toHaveCSS("position", "fixed");
  await expect(palette.getByLabel("Move components palette")).toBeVisible();
  await palette.getByRole("button", { name: "Dock components" }).click();
  await expect(palette).toHaveCSS("position", "absolute");
  await expect(page.getByRole("button", { name: /Ellipse/i })).toHaveCount(0);
});

test("mobile components palette keeps the search and category hierarchy readable", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "This assertion targets the mobile full-height palette.");
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  await page.getByLabel("Open semantic components").click();
  const palette = page.getByRole("complementary", { name: "Semantic components" });
  await expect(palette).toBeVisible();
  await expect(palette.getByRole("button", { name: /Filter AI \/ ML components/i })).toBeVisible();
  await palette.getByLabel("Search semantic components").fill("agent");
  await expect(palette.getByText("AI Agent", { exact: true })).toBeVisible();
});

test("desktop component nodes resize and connector handles create an edge", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Mobile intentionally supports light editing only.");
  await page.goto("/start?template=multi-tenant-saas");
  await page.getByRole("button", { name: /open template canvas/i }).click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });

  const service = page.locator('[data-id="saas-service"]');
  await service.click();
  const beforeResize = await service.boundingBox();
  const resizeHandle = service.locator(".react-flow__resize-control.handle").last();
  await expect(resizeHandle).toBeVisible();
  const resizeBox = await resizeHandle.boundingBox();
  expect(beforeResize).not.toBeNull();
  expect(resizeBox).not.toBeNull();
  if (!beforeResize || !resizeBox) return;
  await page.mouse.move(resizeBox.x + resizeBox.width / 2, resizeBox.y + resizeBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(resizeBox.x + 96, resizeBox.y + 44);
  await page.mouse.up();
  await expect.poll(async () => (await service.boundingBox())?.width ?? 0).toBeGreaterThan(beforeResize.width + 40);

  await page.getByRole("button", { name: /Arrow \(A\)/i }).click();
  const source = page.locator('.react-flow__handle.source[data-nodeid="saas-service"]');
  const target = page.locator('.react-flow__handle.target[data-nodeid="saas-queue"]');
  await expect(source).toBeVisible();
  await expect(target).toBeVisible();
  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  expect(sourceBox).not.toBeNull();
  expect(targetBox).not.toBeNull();
  if (!sourceBox || !targetBox) return;
  const edgesBefore = await page.locator(".react-flow__edge").count();
  await page.mouse.move(sourceBox.x + sourceBox.width / 2, sourceBox.y + sourceBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(targetBox.x + targetBox.width / 2, targetBox.y + targetBox.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator(".react-flow__edge")).toHaveCount(edgesBefore + 1);
});

test("semantic connect mode previews valid targets, explains rejection, and undoes as one action", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Mobile intentionally supports light editing only.");
  await page.goto("/start?template=multi-tenant-saas");
  await generateAndOpen(page);
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });

  const edges = page.locator(".react-flow__edge");
  await expect.poll(async () => edges.count()).toBeGreaterThan(0);
  const edgesBefore = await edges.count();
  const worker = page.locator('[data-id="saas-worker"]');
  const browser = page.locator('[data-id="saas-browser"]');
  const cache = page.locator('[data-id="saas-cache"]');

  await page.getByRole("button", { name: "Connect components (C)" }).click();
  await worker.click();
  await expect(worker.locator('[data-connection-state="source"]')).toBeVisible();
  await expect(cache.locator('[data-connection-state="valid"]')).toBeVisible();
  await expect(browser.locator('[data-connection-state="invalid"]')).toBeVisible();

  await cache.hover();
  await expect(page.locator('.react-flow__edge[data-id="connection-preview"]')).toBeVisible();
  await browser.click();
  await expect(page.getByRole("status").filter({ hasText: "Cannot connect Background worker to Customer browser" })).toBeVisible();
  await expect(edges).toHaveCount(edgesBefore);

  await cache.click();
  await expect(edges).toHaveCount(edgesBefore + 1);
  await (await openCanvasMenu(page, "Edit")).getByRole("button", { name: "Undo", exact: true }).click();
  await expect(edges).toHaveCount(edgesBefore);
  await (await openCanvasMenu(page, "Edit")).getByRole("button", { name: "Redo", exact: true }).click();
  await expect(edges).toHaveCount(edgesBefore + 1);

  const texture = page.getByLabel("Line texture");
  await expect(texture).toBeVisible();
  await texture.selectOption("dashed");
  await expect(texture).toHaveValue("dashed");
  await (await openCanvasMenu(page, "Edit")).getByRole("button", { name: "Undo", exact: true }).click();
  await expect(texture).toHaveValue("solid");

  await worker.click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Pointer / select" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-connection-state="source"]')).toHaveCount(0);
});

test("pointer selection moves nodes, supports multi-selection, and exposes persistent node styles", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Desktop owns marquee selection and node styling.");
  await page.goto("/start?template=multi-tenant-saas");
  await page.getByRole("button", { name: /open template canvas/i }).click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });

  const pointer = page.getByRole("button", { name: "Pointer / select" });
  await pointer.click();
  const flowInitializationErrors: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("node that is not initialized")) flowInitializationErrors.push(message.text());
  });
  const service = page.locator('[data-id="saas-service"]');
  const before = await service.boundingBox();
  expect(before).not.toBeNull();
  if (!before) return;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 + 70, before.y + before.height / 2 + 35, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => (await service.boundingBox())?.x ?? 0).toBeGreaterThan(before.x + 40);

  const gateway = page.locator('[data-id="saas-gateway"]');
  await service.click();
  await gateway.click({ modifiers: ["Shift"] });
  await expect(page.locator(".react-flow__node.selected")).toHaveCount(2);
  await expect(page.getByText("2 selected", { exact: true })).toBeVisible();

  const selectedBefore = await Promise.all([service.boundingBox(), gateway.boundingBox()]);
  const dragFrom = selectedBefore[0];
  expect(dragFrom).not.toBeNull();
  if (!dragFrom) return;
  await page.mouse.move(dragFrom.x + dragFrom.width / 2, dragFrom.y + dragFrom.height / 2);
  await page.mouse.down();
  await page.mouse.move(dragFrom.x + dragFrom.width / 2 + 55, dragFrom.y + dragFrom.height / 2 + 25, { steps: 8 });
  await page.mouse.up();
  const selectedAfter = await Promise.all([service.boundingBox(), gateway.boundingBox()]);
  expect((selectedAfter[0]?.x ?? 0) - (selectedBefore[0]?.x ?? 0)).toBeGreaterThan(30);
  expect((selectedAfter[1]?.x ?? 0) - (selectedBefore[1]?.x ?? 0)).toBeGreaterThan(30);

  const beforeKeyboardMove = await gateway.boundingBox();
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(async () => (await gateway.boundingBox())?.x ?? 0).toBeGreaterThan((beforeKeyboardMove?.x ?? 0) + 4);

  await service.click();
  await page.getByRole("button", { name: "Edit node style" }).click();
  await page.getByLabel("Node style preset").selectOption("tinted");
  await page.getByLabel("Node corner radius").selectOption("24");
  await expect(service.locator('[data-variant="tinted"]')).toBeVisible();
  await expect(service.locator('[data-variant="tinted"]')).toHaveCSS("border-radius", "24px");

  await page.getByRole("button", { name: "Bring to front" }).click();
  await page.keyboard.press("Escape");
  await expect.poll(async () => Number(await service.evaluate((element) => getComputedStyle(element).zIndex))).toBeGreaterThan(14);
  await service.click();
  await page.getByRole("button", { name: "Send to back" }).click();
  await page.keyboard.press("Escape");
  await expect.poll(async () => Number(await service.evaluate((element) => getComputedStyle(element).zIndex))).toBeLessThan(0);

  await expect(page.getByText(/Snap to grid/i)).toHaveCount(0);
  expect(flowInitializationErrors).toEqual([]);
});

test("pointer drag creates an area selection across canvas nodes", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === "mobile", "Desktop owns marquee selection.");
  await page.goto("/start?template=multi-tenant-saas");
  await page.getByRole("button", { name: /open template canvas/i }).click();
  await expect(page).toHaveURL(/\/draft\//, { timeout: 15_000 });
  await page.getByRole("button", { name: "Pointer / select" }).click();

  const pane = page.locator(".react-flow__pane");
  const paneBox = await pane.boundingBox();
  expect(paneBox).not.toBeNull();
  if (!paneBox) return;
  await page.mouse.move(paneBox.x + 90, paneBox.y + 90);
  await page.mouse.down();
  await page.mouse.move(paneBox.x + paneBox.width - 90, paneBox.y + paneBox.height - 170, { steps: 12 });
  await page.mouse.up();
  await expect.poll(async () => page.locator(".react-flow__node.selected").count()).toBeGreaterThan(1);
});

test("the Sandbox explains security outcomes interactively", async ({ page }) => {
  await page.goto("/sandbox");
  await page.getByRole("button", { name: "Access denied" }).click();
  await expect(page.getByRole("button", { name: "Access denied" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Blocked before project data loads")).toBeVisible();
});

test("the landing shows the system example with finite motion and honors reduced motion", async ({ page }) => {
  await page.goto("/");
  const preview = page.getByRole("figure", { name: "Example BuildRAX architecture canvas" });
  await expect(preview.getByText("Booking API")).toBeVisible();
  await expect(preview.getByText("Implementation brief")).toBeVisible();
  const headline = page.getByRole("heading", { name: "Design the system. Then build it." });
  const openingLine = headline.getByText("Design the system.", { exact: true });
  expect(await openingLine.evaluate((element) => getComputedStyle(element).animationIterationCount)).toBe("1");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(openingLine).toHaveCSS("animation-name", "none");
  await page.goto("/sandbox");
  await page.getByRole("button", { name: "Access denied" }).click();
  await expect(page.getByText("Blocked before project data loads")).toBeVisible();
});

test("landing navigation adapts without losing the core sections", async ({ page }, testInfo) => {
  await page.goto("/");
  if (testInfo.project.name === "mobile") {
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(page.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Pricing" })).toBeVisible();
  } else {
    const primaryNavigation = page.getByRole("navigation", { name: "Primary" });
    await expect(primaryNavigation).toBeVisible();
    await expect(primaryNavigation.getByRole("link", { name: "Pricing" })).toBeVisible();
  }
});

test("flow preview explains each handoff and keeps the diagram version intact", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/templates");
  await page.getByRole("article").filter({ has: page.getByRole("heading", { name: "Transactional outbox", exact: true }) }).getByRole("button", { name: "Use template" }).click();
  await page.getByRole("button", { name: "Play preview", exact: true }).click();
  const preview = page.getByRole("complementary", { name: "Architecture flow preview" });
  await expect(preview.getByRole("status")).toHaveText("Overview");
  await preview.getByRole("button", { name: "Next step" }).click();
  await expect(preview.getByRole("status")).toHaveText("Step 1 of 5");
  await expect(preview.getByText("Workspace client passes information to Tenant API.")).toBeVisible();
  await preview.getByRole("button", { name: "Next step" }).click();
  const step = preview.getByRole("region", { name: "Current step" });
  await expect(step.getByRole("heading", { name: "Workspace client → Tenant API" })).toBeVisible();
  await expect(step.getByText("Workspace client asks Tenant API for information or requests a change.")).toBeInViewport();
  await expect(step.getByText("Tenant request", { exact: true })).toBeVisible();
  await expect(step.getByText("The requested information or a reply about whether the change went through.")).toBeVisible();
  await expect(step.getByText("http-rest · HTTPS", { exact: false })).toBeHidden();
  await step.getByText("Technical details", { exact: true }).click();
  await expect(step.getByText("http-rest · HTTPS", { exact: false })).toBeVisible();
  const mask = page.locator("[data-flow-preview-mask] mask");
  await expect(mask).toBeAttached();
  const highlightedPath = page.locator(`.react-flow__edge-path[style*="${await mask.getAttribute("id")}"]`);
  await expect(highlightedPath).toHaveCount(1);
  await expect(page.locator(".react-flow__edge.animated")).toHaveCount(0);
  await preview.getByLabel("Jump to step").selectOption("5");
  await expect(preview.getByRole("status")).toHaveText("Preview complete");
  const results = preview.getByRole("region", { name: "Walkthrough results" });
  await expect(results.getByText("Domain event stream")).toBeVisible();
  await expect(results.getByText("A record that other parts of the system can read and act on.")).toBeVisible();
  await page.clock.install();
  await preview.getByRole("button", { name: "Replay", exact: true }).click();
  await expect(preview.getByRole("status")).toHaveText("Overview");
  await page.clock.fastForward(9500);
  await expect(preview.getByRole("status")).toHaveText("Step 1 of 5");
  await page.clock.fastForward(3500);
  await expect(preview.getByRole("status")).toHaveText("Step 1 of 5");
  await page.clock.fastForward(4000);
  await expect(preview.getByRole("status")).toHaveText("Step 2 of 5");
  await expect(page.locator(".react-flow__edge.animated")).toHaveCount(1);
  await step.getByText("Technical details", { exact: true }).click();
  await expect(preview.getByRole("button", { name: "Play", exact: true })).toBeVisible();
  await preview.getByRole("button", { name: "Close flow preview" }).click();
  await expect(preview).toHaveCount(0);
  await page.getByRole("button", { name: "Play preview", exact: true }).click();
  await expect(preview.getByText("Architecture v1")).toBeVisible();
});
