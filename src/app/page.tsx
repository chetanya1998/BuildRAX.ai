import { headers } from "next/headers";
import { localGuestEnabled } from "@/lib/ai/local-guest";
import { redirect } from "next/navigation";
import { LandingPage } from "@/components/landing/landing-page";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { publicPlanPolicies } from "@/lib/billing/usage";
import { generationModelAvailability, hostedGuestEnabled } from "@/lib/generation-jobs/policy";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ template?: string; code?: string; sb_flow_id?: string }> }) {
  const { template, code, sb_flow_id } = await searchParams;
  if (typeof code === "string" && code) {
    const params = new URLSearchParams({ code });
    if (typeof sb_flow_id === "string") params.set("sb_flow_id", sb_flow_id);
    redirect(`/auth/callback?${params}`);
  }
  const supabase = await createSupabaseServerClient();
  const [auth, pricing] = await Promise.all([supabase?.auth.getUser(), publicPlanPolicies()]);
  const user = auth?.data.user;
  const authenticated = Boolean(user && !user.is_anonymous && (user.email_confirmed_at || user.phone_confirmed_at));
  return <LandingPage authenticated={authenticated} template={typeof template === "string" ? template : undefined} pricing={pricing} models={{ ...generationModelAvailability(), guestFree: !authenticated && hostedGuestEnabled(), localGuest: localGuestEnabled((await headers()).get("host")) }} />;
}
