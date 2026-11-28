import { afterEach, expect, it, vi } from "vitest";
import { POST } from "./route";
import { discoverTemplates } from "@/lib/template-marketplace/discovery";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

vi.mock("@/lib/template-marketplace/discovery", () => ({ discoverTemplates: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: vi.fn() }));
const secret = "a".repeat(32);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

it("authenticates before discovery or database access", async () => {
  vi.stubEnv("TEMPLATE_CURATION_SECRET", secret);
  vi.stubEnv("TEMPLATE_CURATION_ENABLED", "true");
  const response = await POST(new Request("http://localhost/api/internal/template-curation", { method: "POST" }));
  expect(response.status).toBe(401);
  expect(createSupabaseAdminClient).not.toHaveBeenCalled();
  expect(discoverTemplates).not.toHaveBeenCalled();
});

it("skips a completed run without calling external feeds", async () => {
  vi.stubEnv("TEMPLATE_CURATION_SECRET", secret);
  vi.stubEnv("TEMPLATE_CURATION_ENABLED", "true");
  const select = vi.fn();
  select.mockReturnValue({
    eq: () => ({ abortSignal: () => ({ maybeSingle: async () => ({ data: { day: "2026-11-28" }, error: null }) }) }),
  });
  vi.mocked(createSupabaseAdminClient).mockReturnValue({ from: () => ({ select }) } as unknown as ReturnType<typeof createSupabaseAdminClient>);
  const response = await POST(new Request("http://localhost/api/internal/template-curation", { method: "POST", headers: { authorization: `Bearer ${secret}` } }));
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({ status: "already-completed" });
  expect(discoverTemplates).not.toHaveBeenCalled();
});

it("publishes a snapshot for one UTC day and leaves concurrent duplicates alone", async () => {
  vi.stubEnv("TEMPLATE_CURATION_SECRET", secret);
  vi.stubEnv("TEMPLATE_CURATION_ENABLED", "true");
  const read = { eq: () => ({ abortSignal: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) };
  const upsert = vi.fn().mockReturnValue({ select: () => ({ abortSignal: async () => ({ data: [{ day: "2026-11-28" }], error: null }) }) });
  vi.mocked(createSupabaseAdminClient).mockReturnValue({ from: () => ({ select: () => read, upsert }) } as unknown as ReturnType<typeof createSupabaseAdminClient>);
  vi.mocked(discoverTemplates).mockResolvedValue({ entries: [], failedFeeds: 0 });
  const response = await POST(new Request("http://localhost/api/internal/template-curation", { method: "POST", headers: { authorization: `Bearer ${secret}` } }));
  expect(response.status).toBe(200);
  expect(upsert).toHaveBeenCalledWith({ day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), entries: [] }, { onConflict: "day", ignoreDuplicates: true });
  expect(await response.json()).toMatchObject({ status: "completed", published: 0, failedFeeds: 0 });
});
