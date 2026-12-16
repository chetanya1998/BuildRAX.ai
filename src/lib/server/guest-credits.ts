import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { HttpError, ServiceUnavailableError } from "./http";
import { netlifyClientKey, resolveRequestIdentity } from "./request-identity";
import { assertSharedRateScopes } from "./rate-limit";

const limit = 10;
const day = 86_400;
const unavailable = () => new ServiceUnavailableError("Guest AI admission is unavailable.");

// Both buckets are checked and incremented in one transaction. A new browser
// session cannot replenish the network allowance, or vice versa.
async function scopesFor(request: Request, readOnly: boolean) {
  const client = netlifyClientKey(request);
  if (!client) throw unavailable();
  const scopes = ["guest-ai:ip:" + client];
  try {
    const identity = await resolveRequestIdentity(request);
    if (identity.kind !== "guest") throw new HttpError(403, "Use your workspace credits to generate.");
    scopes.push("guest-ai:session:" + identity.subjectKey);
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
  return { remaining: Math.max(0, limit - used), limit, resetsAt: bucket + day * 1000 };
}

export async function reserveGuestCredit(request: Request) {
  const scopes = await scopesFor(request, false);
  try {
    return await assertSharedRateScopes(scopes, {limit, windowSeconds: day});
  } catch (error) {
    if (error instanceof HttpError && error.status === 429)
      throw new HttpError(429, "All 10 free AI credits for this browser or network are used. Choose Basic draft or return after midnight UTC.", error.headers);
    throw error;
  }
}
