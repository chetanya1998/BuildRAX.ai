import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getPattern } from "@/lib/system-design/catalog";
import { patternDiscussionSchema, type PatternDiscussion } from "@/lib/system-design/discovery";

const responseHeaders = { "cache-control": "public, max-age=1800, stale-while-revalidate=3600" };

export async function GET() {
  const client = createSupabaseAdminClient();
  if (!client || process.env.TEMPLATE_CURATION_ENABLED !== "true") return NextResponse.json({ discussions: [] }, { headers: responseHeaders });
  const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString();
  try {
    const { data, error } = await client.from("pattern_curation_runs").select("discussions").gte("day", cutoff.slice(0, 10)).order("day", { ascending: false }).limit(7).abortSignal(AbortSignal.timeout(2_000));
    if (error) throw error;
    const matched = new Map<string, PatternDiscussion>();
    for (const { discussions } of data) {
      if (!Array.isArray(discussions)) continue;
      for (const raw of discussions) {
        const entry = patternDiscussionSchema.safeParse(raw);
        if (entry.success && entry.data.publishedAt >= cutoff && getPattern(entry.data.patternId) && !matched.has(entry.data.patternId)) matched.set(entry.data.patternId, entry.data);
      }
    }
    return NextResponse.json({ discussions: [...matched.values()].slice(0, 10) }, { headers: responseHeaders });
  } catch {
    return NextResponse.json({ discussions: [] }, { headers: { "cache-control": "no-store" } });
  }
}
