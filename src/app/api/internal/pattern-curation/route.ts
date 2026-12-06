import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { apiError, HttpError } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { discoverPatternDiscussions } from "@/lib/system-design/discovery";

export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const expected = Buffer.from(process.env.TEMPLATE_CURATION_SECRET ?? "");
    const provided = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
    if (expected.length < 32 || expected.length !== provided.length || !timingSafeEqual(expected, provided)) throw new HttpError(401, "Curation authentication failed.");
    if (process.env.TEMPLATE_CURATION_ENABLED !== "true") throw new HttpError(503, "Curation is disabled.");
    const client = createSupabaseAdminClient();
    if (!client) throw new HttpError(503, "Curation storage is not configured.");
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const previous = await client.from("pattern_curation_runs").select("day").eq("day", day).abortSignal(AbortSignal.timeout(4_000)).maybeSingle();
    if (previous.error) throw new HttpError(503, "Could not check today’s pattern curation.");
    if (previous.data) return NextResponse.json({ day, status: "already-completed" });
    const { discussions, candidates, failedFeeds } = await discoverPatternDiscussions(now);
    if (failedFeeds && !discussions.length && !candidates.length) throw new HttpError(503, "Pattern discovery was incomplete and found no qualifying discussions.");
    const { data, error } = await client.from("pattern_curation_runs").upsert({ day, discussions, candidates }, { onConflict: "day", ignoreDuplicates: true }).select("day").abortSignal(AbortSignal.timeout(4_000));
    if (error) throw new HttpError(503, "Could not store today’s pattern curation.");
    return NextResponse.json({ day, status: data?.length ? "completed" : "already-completed", discussions: discussions.length, candidates: candidates.length, failedFeeds });
  } catch (error) { return apiError(error); }
}
