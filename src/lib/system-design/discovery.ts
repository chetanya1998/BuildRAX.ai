import { z } from "zod";
import { patterns } from "./catalog";
import { matchesPattern } from "./model";

const dayMs = 86_400_000;
const topicQueries = ["API gateway", "distributed systems", "database architecture", "event driven architecture", "caching", "durable execution", "agent sandbox", "MCP gateway", "LLM gateway", "database branching", "Git storage architecture"];
const hnStory = z.object({ objectID: z.string().regex(/^\d{1,15}$/), title: z.string(), points: z.number().int().nonnegative(), num_comments: z.number().int().nonnegative(), created_at_i: z.number().int() });
const devStory = z.object({ title: z.string(), url: z.string(), public_reactions_count: z.number().int().nonnegative(), comments_count: z.number().int().nonnegative(), published_at: z.string() });
const discussionUrl = z.string().regex(/^https:\/\/(?:news\.ycombinator\.com\/item\?id=\d{1,15}|dev\.to\/[a-z0-9_-]+\/[a-z0-9_-]+)$/i);
export const signalSchema = z.object({ title: z.string().min(1).max(160), url: discussionUrl, points: z.number().int().nonnegative(), comments: z.number().int().nonnegative(), publishedAt: z.string().datetime(), platform: z.enum(["Hacker News", "DEV"]) });
export const patternDiscussionSchema = signalSchema.extend({ patternId: z.string().regex(/^[a-z0-9-]+$/) });
export type PatternDiscussion = z.infer<typeof patternDiscussionSchema>;
type Signal = z.infer<typeof signalSchema>;

async function fetchJson(request: typeof fetch, url: URL) {
  const response = await request(url, { headers: { accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(5_000) });
  if (!response.ok) throw new Error("Discussion feed unavailable.");
  return response.json() as Promise<unknown>;
}

const rank = (signal: Signal) => (signal.points + 2 * signal.comments) / (signal.platform === "Hacker News" ? 30 : 15);
const order = (first: Signal, second: Signal) => rank(second) - rank(first) || second.publishedAt.localeCompare(first.publishedAt) || first.url.localeCompare(second.url);
const specs = patterns.map((pattern) => ({ id: pattern.id, terms: [pattern.name, ...(pattern.discoveryTerms ?? [])] }));

export async function discoverPatternDiscussions(now = new Date(), request: typeof fetch = fetch) {
  const cutoff = now.getTime() - 30 * dayMs;
  const normalize = (signal: Omit<Signal, "publishedAt">, timestamp: number) => {
    if (!Number.isFinite(timestamp) || timestamp < cutoff || timestamp > now.getTime()) return [];
    const minPoints = signal.platform === "Hacker News" ? 30 : 15;
    if (signal.points < minPoints && signal.comments < 10) return [];
    const result = signalSchema.safeParse({ ...signal, title: signal.title.trim().slice(0, 160), publishedAt: new Date(timestamp).toISOString() });
    return result.success ? [result.data] : [];
  };
  const feeds = await Promise.allSettled([
    ...topicQueries.map(async (query) => {
      const url = new URL("https://hn.algolia.com/api/v1/search");
      url.search = new URLSearchParams({ query, tags: "story", numericFilters: `created_at_i>${Math.floor(cutoff / 1000)},points>=10`, hitsPerPage: "12" }).toString();
      const { hits } = z.object({ hits: z.array(z.unknown()) }).parse(await fetchJson(request, url));
      return hits.flatMap((raw) => {
        const parsed = hnStory.safeParse(raw);
        if (!parsed.success) return [];
        const story = parsed.data;
        return normalize({ title: story.title, url: `https://news.ycombinator.com/item?id=${story.objectID}`, points: story.points, comments: story.num_comments, platform: "Hacker News" }, story.created_at_i * 1000);
      });
    }),
    fetchJson(request, new URL("https://dev.to/api/articles?tag=architecture&top=30&per_page=30")).then((data) => z.array(z.unknown()).parse(data).flatMap((raw) => {
      const parsed = devStory.safeParse(raw);
      if (!parsed.success) return [];
      const article = parsed.data;
      return normalize({ title: article.title, url: article.url, points: article.public_reactions_count, comments: article.comments_count, platform: "DEV" }, Date.parse(article.published_at));
    })),
  ]);
  const failedFeeds = feeds.filter((feed) => feed.status === "rejected").length;
  if (failedFeeds === feeds.length) throw new Error("All system design discussion feeds failed.");
  const signals = feeds.flatMap((feed) => feed.status === "fulfilled" ? feed.value : []).sort(order);
  const seen = new Set<string>();
  const mapped = new Map<string, PatternDiscussion>();
  const candidates: Signal[] = [];
  for (const signal of signals) {
    if (seen.has(signal.url)) continue;
    seen.add(signal.url);
    const pattern = specs.find(({ terms }) => terms.some((term) => matchesPattern(signal.title.toLowerCase(), term)));
    if (pattern) {
      if (!mapped.has(pattern.id)) mapped.set(pattern.id, { ...signal, patternId: pattern.id });
    } else if (candidates.length < 10) candidates.push(signal);
  }
  return { discussions: [...mapped.values()].slice(0, 10), candidates, failedFeeds };
}
