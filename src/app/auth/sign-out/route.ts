import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const url = new URL(request.url);
  if (request.headers.get("origin") !== url.origin) return new Response("Forbidden", { status: 403 });
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase?.auth.signOut({ scope: "local" }) ?? {};
  if (error) return new Response("Sign-out is temporarily unavailable. Try again.", { status: 503, headers: { "cache-control": "no-store" } });
  return NextResponse.redirect(new URL("/", url), { status: 303, headers: { "cache-control": "no-store" } });
}
