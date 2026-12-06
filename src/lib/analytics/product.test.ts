import { afterEach, expect, it, vi } from "vitest";

afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("sends allowlisted events only after consent and never includes private URLs", async () => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "phc_fixture");
  vi.stubEnv("NEXT_PUBLIC_POSTHOG_REGION", "eu");
  const capture = vi.fn().mockResolvedValue({});
  vi.stubGlobal("fetch", capture);
  const { analyticsPage, captureProductEvent, setAnalyticsConsent } = await import("./product");
  captureProductEvent("template_opened");
  expect(capture).not.toHaveBeenCalled();
  setAnalyticsConsent(true);
  const surface = analyticsPage("/draft/private-fixture-id");
  expect(surface).toBe("canvas");
  captureProductEvent("page_viewed", surface!);
  expect(capture).toHaveBeenCalledOnce();
  const [url, request] = capture.mock.calls[0];
  expect(url).toBe("https://eu.i.posthog.com/i/v0/e/");
  expect(request).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
  expect(JSON.parse(request.body).properties).toEqual({ page: "canvas", $process_person_profile: false, $geoip_disable: true });
  expect(request.body).not.toContain("private-fixture-id");
  setAnalyticsConsent(false);
  captureProductEvent("mcp_exported");
  expect(capture).toHaveBeenCalledOnce();
});
