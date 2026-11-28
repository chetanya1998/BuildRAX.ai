import type { Page } from "@playwright/test";

export async function openCanvasMenu(page: Page, menu: "File" | "Edit" | "View" | "Tools") {
  const navigation = page.getByRole("navigation", { name: "Canvas menus" });
  const trigger = navigation.getByRole("button", { name: menu, exact: true });
  if ((await trigger.getAttribute("aria-expanded")) !== "true") await trigger.click();
  return navigation.getByRole("group", { name: `${menu} actions` });
}
