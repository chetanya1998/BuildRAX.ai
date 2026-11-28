import { LandingPage } from "@/components/landing/landing-page";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const authenticated = Boolean(supabase && (await supabase.auth.getUser()).data.user);
  return <LandingPage authenticated={authenticated} template={typeof template === "string" ? template : undefined} />;
}
