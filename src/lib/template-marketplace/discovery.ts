import { z } from "zod";
import { architectureIRFromDiagram } from "@/lib/architecture-ir/snapshot";
import { validateArchitectureIR } from "@/lib/architecture-ir/validator";
import { buildRecipe, coreDiscoveryThemes, recipes, type MarketplaceTemplate } from "./recipes";

const storySchema = z.object({
  objectID: z.string().regex(/^\d{1,15}$/),
  title: z.string().trim().min(1),
  url: z.string().nullable().optional(),
  points: z.number().int().nonnegative(),
  num_comments: z.number().int().nonnegative(),
  created_at_i: z.number().int(),
});
const devSchema = z.object({
  title: z.string().trim().min(1),
  url: z.string(),
  public_reactions_count: z.number().int().nonnegative(),
  comments_count: z.number().int().nonnegative(),
  published_at: z.string(),
});
const trustedArticleHosts = new Set(["medium.com", "dev.to", "docs.aws.amazon.com", "learn.microsoft.com", "cloud.google.com", "docs.stripe.com"]);
const daySeconds = 86_400;

function articleUrl(value?: string | null) {
  if (!value || value.length > 2000) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return undefined;
    if (trustedArticleHosts.has(url.hostname) || url.hostname.endsWith(".medium.com")) return url.href;
  } catch { /* An invalid article URL can still have a valid HN discussion. */ }
}

async function fetchJson(url: URL, request: typeof fetch) {
  const response = await request(url, { headers: { accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(6_000) });
  if (!response.ok) throw new Error(`Discovery feed returned ${response.status}.`);
  return response.json() as Promise<unknown>;
}

type Signal = { title: string; url: string; discussionUrl?: string; score: number };
const keywords = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length >= 3);
function matchesTheme(title: string, theme: string) {
  const words = new Set(keywords(title));
  const terms = keywords(theme);
  return terms.filter((term) => words.has(term)).length >= Math.min(2, terms.length);
}

export async function discoverTemplates(now = new Date(), request: typeof fetch = fetch) {
  const cutoff = Math.floor(now.getTime() / 1000) - 30 * daySeconds;
  const until = Math.floor(now.getTime() / 1000);
  const day = Math.floor(until / daySeconds);
  const extraThemes = [...new Set(recipes.map(({ theme }) => theme))].filter((theme) => !coreDiscoveryThemes.includes(theme));
  const rotation = day % extraThemes.length;
  const themes = [...coreDiscoveryThemes, ...[...extraThemes.slice(rotation), ...extraThemes.slice(0, rotation)].slice(0, 4)];
  const dev = fetchJson(new URL("https://dev.to/api/articles?tag=architecture&top=30&per_page=30"), request)
    .then((body) => z.array(z.unknown()).parse(body).flatMap((item): Signal[] => {
      const parsed = devSchema.safeParse(item);
      if (!parsed.success) return [];
      const { title, url, public_reactions_count, comments_count, published_at } = parsed.data;
      const date = Date.parse(published_at) / 1000;
      const canonical = articleUrl(url);
      return canonical && date >= cutoff && date <= until && public_reactions_count >= 10
        ? [{ title: title.slice(0, 160), url: canonical, score: public_reactions_count + 2 * comments_count }]
        : [];
    }));
  const responses = await Promise.allSettled([
    ...themes.map(async (theme) => {
      const url = new URL("https://hn.algolia.com/api/v1/search");
      url.search = new URLSearchParams({ query: theme, tags: "story", numericFilters: `created_at_i>${cutoff},points>=10`, hitsPerPage: "12" }).toString();
      const { hits } = z.object({ hits: z.array(z.unknown()) }).parse(await fetchJson(url, request));
      return hits.flatMap((item): Signal[] => {
        const story = storySchema.safeParse(item);
        if (!story.success) return [];
        const { objectID, title, points, num_comments, created_at_i } = story.data;
        if (points < 10 || created_at_i < cutoff || created_at_i > until || !matchesTheme(title, theme)) return [];
        const discussionUrl = `https://news.ycombinator.com/item?id=${objectID}`;
        return [{ title: title.slice(0, 160), url: articleUrl(story.data.url) ?? discussionUrl, discussionUrl, score: points + 2 * num_comments }];
      });
    }),
    dev,
  ]);
  const failedFeeds = responses.filter((result) => result.status === "rejected").length;
  if (failedFeeds === responses.length) throw new Error("All template discovery feeds failed.");

  const devResult = responses.at(-1);
  const devSignals = devResult?.status === "fulfilled" ? devResult.value : [];
  const seen = new Set<string>();
  const entries: MarketplaceTemplate[] = [];
  for (const [index, theme] of themes.entries()) {
    const result = responses[index];
    const candidates = [
      ...(result.status === "fulfilled" ? result.value : []),
      ...devSignals.filter((story) => matchesTheme(story.title, theme)),
    ].sort((a, b) => b.score - a.score || a.url.localeCompare(b.url));
    const signal = candidates.find((story) => !seen.has(story.url));
    if (!signal) continue;
    seen.add(signal.url);
    const matchingRecipes = recipes.filter((recipe) => recipe.theme === theme);
    const recipe = matchingRecipes[day % matchingRecipes.length];
    const template = buildRecipe(recipe, { title: signal.title, url: signal.url, discussionUrl: signal.discussionUrl });
    const validation = validateArchitectureIR(architectureIRFromDiagram(template.diagram));
    if (!validation.valid) throw new Error(`Invalid marketplace template: ${recipe.id}.`);
    entries.push({ ...template, refreshedAt: now.toISOString(), signalScore: signal.score });
  }
  return { entries, failedFeeds };
}
