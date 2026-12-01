const key = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
export const analyticsAvailable = Boolean(key?.startsWith("phc_"));
const host = process.env.NEXT_PUBLIC_POSTHOG_REGION === "eu" ? "https://eu.i.posthog.com" : "https://us.i.posthog.com";
export const preferenceKey = "buildrax-analytics-consent";
export const preferenceEvent = "buildrax-analytics-preference";
const sessionKey = "buildrax-analytics-session";

type Page = "home" | "templates" | "case-studies" | "case-study" | "system-design" | "design-pattern" | "how-it-works" | "sign-in" | "workspace" | "canvas";
type ProductEvent = [event: "page_viewed", page: Page] | [event: "email_code_requested" | "email_code_verified" | "generation_requested" | "generation_completed" | "template_opened" | "pattern_opened" | "pattern_inserted" | "pattern_preview_completed" | "guest_draft_saved" | "mcp_exported"];

export function analyticsConsent() {
  if (typeof window === "undefined") return false;
  try { return navigator.doNotTrack !== "1" && !(navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl && localStorage.getItem(preferenceKey) === "yes"; }
  catch { return false; }
}

export function setAnalyticsConsent(enabled: boolean) {
  try {
    localStorage.setItem(preferenceKey, enabled ? "yes" : "no");
    if (!enabled) sessionStorage.removeItem(sessionKey);
    window.dispatchEvent(new Event(preferenceEvent));
  } catch { /* Analytics stays disabled when storage is unavailable. */ }
}

export function captureProductEvent(...[event, page]: ProductEvent) {
  if (!analyticsAvailable || !analyticsConsent()) return;
  try {
    const distinctId = sessionStorage.getItem(sessionKey) ?? crypto.randomUUID();
    sessionStorage.setItem(sessionKey, distinctId);
    void fetch(`${host}/i/v0/e/`, {
      method: "POST", keepalive: true, credentials: "omit", referrerPolicy: "no-referrer",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ api_key: key, event, distinct_id: distinctId, properties: { $process_person_profile: false, $geoip_disable: true, ...(page ? { page } : {}) } }),
    }).catch(() => undefined);
  } catch { /* Analytics must never block the user journey. */ }
}

export function analyticsPage(path: string): Page | undefined {
  switch (path) {
    case "/": return "home";
    case "/templates": return "templates";
    case "/case-studies": return "case-studies";
    case "/system-design": return "system-design";
    case "/how-it-works": return "how-it-works";
    case "/sign-in": return "sign-in";
    case "/dashboard": return "workspace";
  }
  if (path.startsWith("/case-studies/")) return "case-study";
  if (path.startsWith("/system-design/")) return "design-pattern";
  if (path.startsWith("/draft/") || /^\/projects\/[^/]+\/canvas$/.test(path)) return "canvas";
}
