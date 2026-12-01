import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeAuthReturnPath, signInPath } from "@/lib/auth/return-path";

const expiredLinkCodes = new Set(["otp_expired", "flow_state_expired", "flow_state_not_found"]);

function redirectOnBrowserHost(path: string) {
  // Next's internal request origin can differ from the browser host that owns the session cookie.
  return new NextResponse(null, {
    status: 307,
    headers: { location: path, "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const flowId = url.searchParams.get("sb_flow_id");
  const next = safeAuthReturnPath(url.searchParams.get("next"));
  const fail = (reason: "not-configured" | "expired-link" | "same-browser" | "failed") =>
    redirectOnBrowserHost(`${signInPath(next)}&error=${reason}`);

  if (expiredLinkCodes.has(url.searchParams.get("error_code") ?? "")) return fail("expired-link");
  const supabase = await createSupabaseServerClient();
  if (!supabase) return fail("not-configured");
  if (!code) return fail("failed");

  try {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
    if (!error && data.session) return redirectOnBrowserHost(next);
    if (error?.name === "AuthPKCECodeVerifierMissingError" || error?.code === "bad_code_verifier") return fail("same-browser");
    if (expiredLinkCodes.has(error?.code ?? "")) return fail("expired-link");
  } catch {
    return fail("failed");
  }
  return fail("failed");
}
