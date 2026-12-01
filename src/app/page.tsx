import { LandingPage } from "@/components/landing/landing-page";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { publicPlanPolicies } from "@/lib/billing/usage";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const [auth, pricing] = await Promise.all([supabase?.auth.getUser(), publicPlanPolicies()]);
  return <LandingPage authenticated={Boolean(auth?.data.user)} template={typeof template === "string" ? template : undefined} pricing={pricing} />;
}
