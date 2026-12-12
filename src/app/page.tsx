import { LandingPage } from "@/components/landing/landing-page";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { publicPlanPolicies } from "@/lib/billing/usage";
import { generationModelAvailability } from "@/lib/generation-jobs/policy";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const [auth, pricing] = await Promise.all([supabase?.auth.getUser(), publicPlanPolicies()]);
  const user = auth?.data.user;
  const authenticated = Boolean(user && !user.is_anonymous && (user.email_confirmed_at || user.phone_confirmed_at));
  return <LandingPage authenticated={authenticated} template={typeof template === "string" ? template : undefined} pricing={pricing} models={generationModelAvailability()} />;
}
