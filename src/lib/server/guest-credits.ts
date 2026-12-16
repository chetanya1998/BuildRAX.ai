import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { HttpError, ServiceUnavailableError } from "./http";
import { netlifyClientKey, resolveRequestIdentity } from "./request-identity";
import { assertSharedRateScopes, consumeScopes } from "./rate-limit";

const limit = 10;
const day = 86_400;
const unavailable = () => new ServiceUnavailableError("Guest AI admission is unavailable.");

// Both buckets are checked and incremented in one transaction. A new browser
// session cannot replenish the network allowance, or vice versa.
async function scopesFor(request: Request, readOnly: boolean) {
  const client = netlifyClientKey(request);
  if (!client) throw unavailable();
  const scopes = ["guest-success:ip:" + client];
  try {
    const identity = await resolveRequestIdentity(request);
    if (identity.kind !== "guest") throw new HttpError(403, "Use your workspace credits to generate.");
    scopes.push("guest-success:session:" + identity.subjectKey);
  } catch (error) {
    // A first visit has no cookie yet. Only the public balance can be read.
    if (!readOnly || !(error instanceof HttpError) || error.status !== 401) throw error;
  }
  return scopes;
}

export async function readGuestCredits(request: Request) {
  const scopes = await scopesFor(request, true);
  const admin = createSupabaseAdminClient();
  if (!admin) throw unavailable();
  const bucket = Math.floor(Date.now() / (day * 1000)) * day * 1000;
  const { data, error } = await admin.from("generation_rate_windows").select("request_count")
    .in("scope_key", scopes).eq("bucket_start", new Date(bucket).toISOString());
  if (error || !data) throw unavailable();
  const used = Math.max(0, ...data.map(row => row.request_count));
  return { basis: "completed", remaining: Math.max(0, limit - used), limit, resetsAt: bucket + day * 1000 };
}

const exhausted = () => new HttpError(429, "All 10 free AI credits for this browser or network are used. Choose Basic draft or return after midnight UTC.");

export async function admitGuest(request: Request) {
  const scopes = await scopesFor(request, false);
  if (!(await readGuestCredits(request)).remaining) throw exhausted();
  // Bound provider work separately, including abandoned and unsuccessful jobs.
  await assertSharedRateScopes(scopes.map(scope => "burst:" + scope), {limit: 12, windowSeconds: 600});
  return scopes;
}

export async function chargeCompletedJob(scopes: string[], key: string, started: number) {
  const receipt = "guest-result:" + key;
  async function alreadyPaid() {
    const admin = createSupabaseAdminClient();
    if (!admin) throw unavailable();
    const {data, error} = await admin.from("generation_rate_windows").select("request_count").eq("scope_key", receipt);
    if (error || !data) throw unavailable();
    return data.some(row => row.request_count > 0);
  }
  // A short-lived result may still be readable after the UTC reset.
  if (Math.floor(started / 86400000) !== Math.floor(Date.now() / 86400000) && await alreadyPaid()) return;
  try {
    await consumeScopes([
      ...scopes.map(scope => ({scope, requestLimit: limit, costLimit: 1})),
      {scope: receipt, requestLimit: 1, costLimit: 1},
    ], day, 0);
  } catch (error) {
    if (!(error instanceof HttpError) || error.status !== 429) throw error;
    // The same transaction checks both daily balances and the job receipt.
    if (!await alreadyPaid()) throw exhausted();
  }
}
