import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
test.skip(!process.env.LIVE_REPOSITORIES,"Requires internet and local server");
for(const [slug,repo] of [["voting","dockersamples/example-voting-app"],["realworld","gothinkster/node-express-realworld-example-app"]]){
  test("public import "+slug,async({page})=>{
    test.setTimeout(78000);
    await page.goto("/");
    await page.getByRole("link",{name:"Reverse engineer a repository"}).click();
    await page.getByRole("textbox",{name:"Repository URL"}).fill("https://github.com/"+repo);
    const response=page.waitForResponse(r=>r.url().endsWith("/api/v1/repository-imports") && r.status()!==401);
    await page.getByRole("button",{name:"Analyze repository"}).click();
    const r=await response;
    const result=await r.json();
    expect(r.ok(),result.error).toBeTruthy();
    expect(result.ir.componentDesign.workflows.length).toBeGreaterThan(1);
    mkdirSync(".local-designs/repositories",{recursive:true});
    writeFileSync(".local-designs/repositories/"+slug+".json",JSON.stringify({ir:result.ir,diagram:result.diagram,document:result.document,model:"Source import"}));
    await expect(page.getByRole("region",{name:"Repository overview"})).toBeVisible();
    await expect(page.getByText("Sampled file tree",{exact:true})).toBeVisible();
    await expect(page.getByText("README outline",{exact:true})).toBeVisible();
    await expect(page.locator('a[href*="/blob/"]').first()).toHaveAttribute("href",new RegExp("/blob/"+result.review.revision+"/"));
    await page.getByRole("button",{name:"Generate architecture"}).click();
    await expect(page.getByLabel("Diagram title")).toHaveValue(repo,{timeout:15000});
    await page.reload();
    await expect(page.getByLabel("Diagram title")).toHaveValue(repo);
    await page.getByRole("button",{name:"Source findings"}).click();
    await expect(page.locator('a[href*="/blob/"]').first()).toBeVisible();
    await page.getByRole("button",{name:"Source findings"}).click();
    await page.getByRole("button",{name:"Feature viewer"}).click();
    await expect(page.getByRole("combobox",{name:"Workflow",exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Component design",exact:true}).click();
    await expect(page.locator(".react-flow__node")).toHaveCount(result.ir.componentDesign.components.length);
    await expect(page.getByRole("combobox",{name:"Workflow",exact:true})).toBeVisible();
  });
}
