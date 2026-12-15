import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

test.skip(!process.env.LOCAL_REVIEW_INPUT, "Requires locally generated review files");

const version = process.env.LOCAL_REVIEW_VERSION === "review" ? "review" : process.env.LOCAL_REVIEW_VERSION === "revised" ? "revised" : "";
for (const slug of ["shortener", "delivery", "streaming", "exchange", "factory"]) {
  test(slug + " renders both " + version + " views", async ({ page }) => {
    const {ir} = JSON.parse(readFileSync(".local-designs/" + (version ? version + "/" : "") + slug + ".json", "utf8"));
    for (const view of ["highLevel", "components"]) {
      const expected = view === "components" ? ir.componentDesign : ir;
      await page.goto("/local-designs?sample=" + slug + "&version=" + version + "&view=" + view);
      await expect(page.locator(".react-flow__node")).toHaveCount(expected.components.length);
      await page.getByRole("button", {name:"Play preview", exact:true}).click();
      await expect(page.getByRole("button", {name:"Play preview", exact:true})).toBeDisabled();
      if (ir.componentDesign.workflows) {
        const picker = page.getByRole("combobox", {name:"Workflow", exact:true});
        for (const [index, walk] of ir.componentDesign.workflows.entries()) {
          await picker.selectOption("workflow-" + index);
          await page.getByRole("combobox", {name:"Jump to step"}).selectOption({label:"Walkthrough results"});
          const results = page.getByLabel("Walkthrough results", {exact:true});
          await expect(results).toContainText(walk.outcome);
          await expect(results).toContainText(walk.onFailure);
        }
      }
    }
  });
}
