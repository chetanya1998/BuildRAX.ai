import "server-only";

import { unstable_cache } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { HttpError } from "@/lib/server/http";
import { plans, type AccountUsage, type PlanPolicy } from "./plans";

export const publicPlanPolicies = unstable_cache(async (): Promise<PlanPolicy[]> => {
  const result = await createSupabaseAdminClient()?.from("plan_limits").select("plan,project_limit,monthly_credits");
  return Object.values(plans).map((plan) => {
    const configured = result?.data?.find((row) => row.plan === plan.id);
    return configured ? { ...plan, projectLimit: configured.project_limit, monthlyCredits: configured.monthly_credits } : plan;
  });
}, ["buildrax-plan-policies"], { revalidate: 60 });

function admin() {
  const client = createSupabaseAdminClient();
  if (!client) throw new HttpError(503, "Credit service is temporarily unavailable.");
  return client;
}

export async function accountUsage(userId: string): Promise<AccountUsage> {
  const { data, error } = await admin().rpc("account_usage", { target_user: userId });
  const row = data?.[0];
  if (error || !row) throw new HttpError(503, "Credit balance is temporarily unavailable.");
  return { plan: row.plan, projectLimit: row.project_limit, projectsUsed: row.projects_used, creditLimit: row.credits_limit, creditsRemaining: Math.max(0, row.credits_limit - row.credits_used), resetsAt: row.resets_at };
}

export async function admitEditCredit(userId: string, requestId: string) {
  const { data, error } = await admin().rpc("admit_ai_edit", { target_user: userId, request_uuid: requestId });
  if (error?.code === "P0001") {
    const retry = error.message.match(/:(\d+)$/)?.[1] ?? "60";
    throw new HttpError(429, "You’ve used your monthly AI credits.", { "retry-after": retry });
  }
  if (error) throw new HttpError(503, "Credit service is temporarily unavailable.");
  if (data !== true) throw new HttpError(409, "This edit request has already been submitted.");
}

export async function refundEditCredit(userId: string, requestId: string) {
  const { error } = await admin().from("ai_edit_credits").delete().eq("user_id", userId).eq("request_id", requestId);
  if (error) console.error("BuildRAX could not refund a failed AI edit", { code: error.code });
}
