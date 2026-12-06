import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

const { exchange } = vi.hoisted(() => ({ exchange: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { exchangeCodeForSession: exchange } }),
}));

const base = "http://127.0.0.1:3000";
async function callback(query: string) {
  const response = await GET(new Request(`http://localhost:3000/auth/callback?${query}`));
  expect(response.status).toBe(307);
  const location = response.headers.get("location")!;
  expect(location).toMatch(/^\/(?!\/)/);
  expect(response.headers.get("cache-control")).toBe("no-store");
  return new URL(location, base);
}

describe("email confirmation callback", () => {
  beforeEach(() => exchange.mockReset());

  it("passes a flow ID to Supabase and keeps the original draft destination", async () => {
    exchange.mockResolvedValue({ data: { session: {} }, error: null });
    const result = await callback("code=example&sb_flow_id=example-flow&next=%2Fdraft%2Fexample%3Fmigrate%3D1");
    expect(exchange).toHaveBeenCalledWith("example", { flowId: "example-flow" });
    expect(result.href).toBe(`${base}/draft/example?migrate=1`);
  });

  it("explains a missing or mismatched verifier without forwarding auth data", async () => {
    exchange.mockResolvedValue({ data: { session: null }, error: { name: "AuthPKCECodeVerifierMissingError" } });
    const result = await callback("code=example&next=%2Fdashboard");
    expect(result.href).toBe(`${base}/sign-in?next=%2Fdashboard&error=same-browser`);
  });

  it("recognizes an expired email link without attempting a code exchange", async () => {
    const result = await callback("error_code=otp_expired&error_description=upstream-info");
    expect(result.href).toBe(`${base}/sign-in?next=%2Fdashboard&error=expired-link`);
    expect(exchange).not.toHaveBeenCalled();
  });
});
