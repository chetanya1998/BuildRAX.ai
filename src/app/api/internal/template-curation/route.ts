import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { apiError, HttpError } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { discoverTemplates } from "@/lib/template-marketplace/discovery";

export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const expected = Buffer.from(process.env.TEMPLATE_CURATION_SECRET ?? "");
    const provided = Buffer.from(request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "");
    if (expected.length < 32 || expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
      throw new HttpError(401, "Template curation authentication failed.");
    }
    if (process.env.TEMPLATE_CURATION_ENABLED !== "true") throw new HttpError(503, "Template curation is disabled.");
    const client = createSupabaseAdminClient();
    if (!client) throw new HttpError(503, "Template storage is not configured.");
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const { data, error: lookupError } = await client.from("template_marketplace_runs").select("day").eq("day", day).abortSignal(AbortSignal.timeout(5_000)).maybeSingle();
    if (lookupError) throw new HttpError(503, "Could not check today’s curation run.");
    if (data) return NextResponse.json({ day, status: "already-completed" });
    const { entries, failedFeeds } = await discoverTemplates(now);
    if (failedFeeds && !entries.length) throw new HttpError(503, "Discovery was incomplete and found no qualifying sources.");
    const { data: inserted, error } = await client.from("template_marketplace_runs")
      .upsert({ day, entries }, { onConflict: "day", ignoreDuplicates: true }).select("day").abortSignal(AbortSignal.timeout(5_000));
    if (error) throw new HttpError(503, "Could not publish curated templates.");
    return NextResponse.json({ day, status: inserted?.length ? "completed" : "already-completed", published: inserted?.length ? entries.length : 0, failedFeeds });
  } catch (error) { return apiError(error); }
}
