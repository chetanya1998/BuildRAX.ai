import { expect, test } from "@playwright/test";

test("landing sign-in uses the dedicated auth surface", async ({ page }) => {
  await page.goto("/");
  const menu = page.getByRole("button", { name: "Open navigation" });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("link", { name: "Sign in" }).first().click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("heading", { name: "Continue to BuildRAX" })).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
});

test("an unsafe callback destination is replaced by the dashboard", async ({ page }) => {
  await page.goto("/auth/callback?next=https%3A%2F%2Fattacker.example");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fdashboard&error=(failed|not-configured)$/);
  await expect(page.getByRole("heading", { name: "Continue to BuildRAX" })).toBeVisible();
});

test("offers free signup and preserves the return destination when switching auth modes", async ({ page }) => {
  await page.goto("/sign-in?next=%2F%23design");
  await page.getByRole("link", { name: "Create a free account" }).click();
  await expect(page).toHaveURL(/mode=signup&next=%2F%23design/);
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Email me a signup link" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/sign-in\?next=%2F%23design$/);
  await expect(page.getByRole("button", { name: "Email me a sign-in link" })).toBeVisible();
});
