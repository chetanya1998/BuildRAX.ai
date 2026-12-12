import { accountUsage } from "@/lib/billing/usage";
import { apiError, HttpError } from "@/lib/server/http";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { liveGenerationConfig } from "@/lib/generation-jobs/policy";

export async function GET() {
  try {
    const supabase = await createSupabaseServerClient();
    const user = (await supabase?.auth.getUser())?.data.user;
    if (!user || user.is_anonymous) throw new HttpError(401, "Sign in to see your AI credit balance.");
    return Response.json({ usage: await accountUsage(user.id), liveAI: Boolean(liveGenerationConfig()) }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return apiError(error); }
}
