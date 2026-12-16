import { expect, test } from "@playwright/test";
import { analyzeRepository } from "../../src/lib/repository-import/analyze";
import { parseRepositoryLocation } from "../../src/lib/repository-import/source";

test("imports a repository, shows its source findings and previews a read-only map", async ({ page }) => {
  const files = [
    { path: "app/page.tsx", text: 'fetch("/api/orders");' },
    { path: "app/api/orders/route.ts", text: 'import { Pool } from "pg";' },
  ];
  const location = parseRepositoryLocation("https://github.com/fixture/orders");
  const result = analyzeRepository({ name: location.name, location, revision: "1".repeat(40), entries: files, files });
  await page.route("**/api/v1/repository-imports", (route) => route.fulfill({ json: result }));
  await page.route("**/api/v1/usage", (route) => route.fulfill({ status: 401, json: {} }));
  await page.goto("/");
  await page.getByRole("link", { name: "Reverse engineer a repository" }).click();
  await page.getByRole("textbox", { name: "Repository URL" }).evaluate((input,address)=>{
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain",address);
    input.dispatchEvent(new ClipboardEvent("paste",{clipboardData,bubbles:true,cancelable:true}));
  },location.url);
  await expect(page.getByRole("region",{name:"Repository overview"})).toBeVisible();
  await page.getByRole("button",{name:"Generate architecture"}).click();
  await expect(page.getByLabel("Diagram title")).toHaveValue("fixture/orders", { timeout: 15_000 });
  const repository = page.getByRole("group", { name: "Repository architecture" });
  await repository.getByRole("button", { name: "Source findings" }).click();
  await expect(page.getByRole("link", { name: "app/page.tsx", exact: true }).first()).toHaveAttribute("href", `https://github.com/fixture/orders/blob/${"1".repeat(40)}/app/page.tsx`);
  await expect(repository.getByRole("button", { name: "Transform with AI" })).toHaveCount(0);
  await repository.getByRole("button", { name: "Source findings" }).click();
  await page.getByRole("button", { name: "Play preview" }).click();
  for (const role of ["Senior Architect","Principal Architect","Software Engineer"]) {
    await expect(page.getByText(role,{exact:true})).toBeAttached();
  }
});
