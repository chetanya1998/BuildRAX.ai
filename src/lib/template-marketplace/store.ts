import "server-only";

import { z } from "zod";
import { diagramSchema } from "@/lib/domain/schema";
import { templates } from "@/lib/domain/templates";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { saasTemplates, type MarketplaceTemplate } from "./recipes";

const url = z.string().url().max(2000).startsWith("https://");
const entrySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+-extended$/).max(100),
  name: z.string().min(1).max(160),
  description: z.string().min(1).max(600),
  category: z.string().min(1).max(100),
  diagram: diagramSchema,
  sources: z.array(z.object({ title: z.string().min(1).max(160), url, discussionUrl: url.optional() })).min(2).max(2),
  refreshedAt: z.string().datetime(),
  signalScore: z.number().int().nonnegative(),
  saas: z.literal(true),
});

export async function getMarketplace(): Promise<MarketplaceTemplate[]> {
  const library = [...templates, ...saasTemplates];
  const client = createSupabaseAdminClient();
  if (!client) return library;
  const cutoff = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  try {
    const { data, error } = await client.from("template_marketplace_runs").select("entries").gte("day", cutoff).order("day", { ascending: false }).limit(31).abortSignal(AbortSignal.timeout(2_500));
    if (error) throw error;
    const published = new Map<string, MarketplaceTemplate>();
    for (const { entries } of data) {
      if (!Array.isArray(entries)) continue;
      for (const raw of entries) {
        const parsed = entrySchema.safeParse(raw);
        if (parsed.success && !published.has(parsed.data.id)) published.set(parsed.data.id, parsed.data);
      }
    }
    return [...library, ...published.values()];
  } catch {
    console.warn("[template-marketplace] Daily snapshots unavailable; serving the starter library.");
    return library;
  }
}
