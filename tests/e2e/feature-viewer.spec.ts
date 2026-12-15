import {test,expect} from "@playwright/test";
test.skip(!process.env.LOCAL_REVIEW_INPUT,"Uses the local snapshots");
for(const [sample,feature] of [["voting","POST /"],["realworld","POST /articles"],["factory","Forward engineering"]]) {
  test("keeps the active step across design levels · "+sample,async({page})=>{
    await page.goto("/local-designs?sample="+sample+"&version=review&preview=features");
    const picker=page.getByRole("combobox",{name:"Workflow",exact:true});
    const option=picker.getByRole("option").filter({hasText:feature}).first();
    const value=await option.getAttribute("value",{timeout:6000});
    await picker.selectOption(value!);
    await expect(page.getByLabel("Feature breakdown").locator("strong").first()).toContainText(feature);
    await page.getByRole("button",{name:/^Feature step 2 ·/}).click();
    const section=page.getByLabel("Feature breakdown");
    await expect(section.getByText(/^Step 2 of/)).toBeVisible();
    const evidence=await section.locator("p").first().textContent();
    await page.getByRole("button",{name:"Component design",exact:true}).click();
    await expect(picker).toHaveValue(value!);
    await expect(section.getByText(/^Step 2 of/)).toBeVisible();
    await expect(section.locator("p").first()).toHaveText(evidence!);
    await expect(section.getByText(/^HLD · /)).toBeVisible();
    await expect(section.locator('[aria-current="step"]')).toHaveText("2");
    await page.getByRole("button",{name:"Next step",exact:true}).click();
    await expect(section.getByText(/^Step 3 of/)).toBeVisible();
    await page.getByRole("button",{name:"High-level design",exact:true}).click();
    await expect(section.getByText(/^Step 3 of/)).toBeVisible();
    if(process.env.REVIEW_SCREENSHOTS) await page.waitForTimeout(500);
    if(process.env.REVIEW_SCREENSHOTS) await page.screenshot({path:"/tmp/check-"+sample+".png"});
  });
}
test("landing has two visible entry points",async({page})=>{
  await page.goto("/");
  await expect(page.getByRole("link",{name:"Reverse engineer a repository"})).toBeInViewport();
  if(process.env.REVIEW_SCREENSHOTS) await page.screenshot({path:"/tmp/check-home.png"});
});

test("deep links to article creation",async({page})=>{
  await page.goto("/local-designs?sample=realworld&preview=features&feature=3");
  await expect(page.getByLabel("Feature breakdown").locator("strong").first()).toContainText("POST /articles");
});

test("shared resources highlight across feature boundaries", async ({page})=>{
  await page.goto("/local-designs?sample=voting&preview=features&feature=1");
  const map=page.getByRole("region",{name:"Feature map"});
  await expect(map.locator("section")).toHaveCount(5);
  const vote=map.getByRole("region",{name:"vote API · POST /"});
  await vote.getByRole("button",{name:/PostgreSQL/}).click();
  await expect(map.locator('[data-related=true]').first()).toContainText("Shared");
  await page.getByText("How the whole feature works").click();
  await expect(page.getByLabel("Feature breakdown")).toContainText("worker/Program.cs");
  await page.getByRole("button",{name:"Component design",exact:true}).click();
  await expect(vote).toContainText("vote/app.py");
  await expect(vote).toHaveAttribute("data-selected","true");
  if(process.env.REVIEW_SCREENSHOTS) await page.screenshot({path:"/tmp/vote-components.png"});
});
