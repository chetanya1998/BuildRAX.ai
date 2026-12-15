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

test("an unsafe callback destination is replaced without changing the browser host", async ({ page, baseURL }) => {
  await page.goto("/auth/callback?next=https%3A%2F%2Fattacker.example");
  await expect(page).toHaveURL(/\/sign-in\?next=%2Fdashboard&error=(failed|not-configured)$/);
  expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
  await expect(page.getByRole("heading", { name: "Continue to BuildRAX" })).toBeVisible();
});

test("signup and sign-in share an email-only form and keep the guest destination", async ({ page }) => {
  await page.goto("/sign-in?mode=signup&next=%2Fdraft%2Fexample%3Fmigrate%3D1");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Continue to BuildRAX" })).toBeVisible();
  await expect(main.getByRole("button", { name: "Email me a sign-in link or code" })).toBeVisible();
  await expect(main.getByText(/Google|GitHub/)).toHaveCount(0);
  await expect(main.getByRole("link", { name: "Continue without signing in" })).toHaveAttribute("href", "/draft/example");
});

test("one email request and one code verification finish on the same browser host", async ({ page }) => {
  const authRequests: { path: string; email: string; token?: string; type?: string }[] = [];
  const user = { id: "b52f004c-47ce-4988-bbbc-bafe6bac5a98", aud: "authenticated", role: "authenticated", email: "otp@example.com", app_metadata: {}, user_metadata: {}, created_at: "2026-11-30T00:00:00Z" };
  const jwtPart = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const accessToken = `${jwtPart({ alg: "HS256", typ: "JWT" })}.${jwtPart({ sub: user.id, exp: Math.floor(Date.now() / 1_000) + 3_600, aud: user.aud })}.fixture`;
  await page.route((url) => url.pathname.startsWith("/auth/v1/"), async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const headers = {
      "access-control-allow-origin": new URL(page.url()).origin,
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": request.headers()["access-control-request-headers"] ?? "apikey, authorization, content-type, x-client-info, x-supabase-api-version",
    };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (request.method() !== "POST" || !["/auth/v1/otp", "/auth/v1/verify"].includes(pathname)) return route.abort();
    const { email, token, type } = request.postDataJSON();
    authRequests.push({ path: pathname, email, ...(token ? { token, type } : {}) });
    await route.fulfill({ headers, json: pathname.endsWith("/otp") ? {} : { access_token: accessToken, token_type: "bearer", expires_in: 3600, refresh_token: "local-test-fixture", user } });
  });

  await page.goto("/sign-in?next=%2Fsystem-design");
  const send = page.getByRole("button", { name: "Email me a sign-in link or code" });
  test.skip(await send.isDisabled(), "Requires browser Supabase configuration in the local preview");
  const entryUrl = page.url();
  await page.getByLabel("Email address").fill(user.email);
  await send.click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
  await expect(page).toHaveURL(entryUrl);
  await expect(page.getByText(/confirmation link/i)).toHaveCount(0);
  await page.getByLabel("Verification code").fill("123456");
  await page.getByRole("button", { name: "Verify and continue" }).click();
  await expect(page).toHaveURL(new URL("/system-design", entryUrl).href);
  expect(authRequests).toEqual([
    { path: "/auth/v1/otp", email: user.email },
    { path: "/auth/v1/verify", email: user.email, token: "123456", type: "email" },
  ]);
  expect((await page.context().cookies()).some(({ name }) => /^sb-.+-auth-token(?:\.\d+)?$/.test(name))).toBe(true);
});
