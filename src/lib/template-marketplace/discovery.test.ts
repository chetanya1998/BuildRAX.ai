import { describe, expect, it, vi } from "vitest";
import { architectureIRFromDiagram } from "@/lib/architecture-ir/snapshot";
import { validateArchitectureIR } from "@/lib/architecture-ir/validator";
import { buildRecipe, recipes, saasTemplates } from "./recipes";
import { discoverTemplates } from "./discovery";

const now = new Date("2026-11-28T02:30:00Z");
const recent = Math.floor(now.getTime() / 1000) - 10;
const discussion = { title: "Test discussion", url: "https://medium.com/example" };

describe("template marketplace", () => {
  it("has forty sourced SaaS starters and validates each original and extended graph", () => {
    expect(saasTemplates).toHaveLength(40);
    const templates = [...saasTemplates, ...recipes.map((recipe) => buildRecipe(recipe, discussion))];
    expect(new Set(templates.map((item) => item.id)).size).toBe(80);
    for (const template of templates) {
      expect(template.sources?.[0].url).toMatch(/^https:\/\//);
      expect(validateArchitectureIR(architectureIRFromDiagram(template.diagram)).errors, template.id).toEqual([]);
    }
  });

  it("ranks recent matching stories and keeps links without fetching article pages", async () => {
    const request = vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input));
      if (url.hostname === "dev.to") return Response.json([]);
      expect(url.hostname).toBe("hn.algolia.com");
      return Response.json({ hits: url.searchParams.get("query") === "multi tenant SaaS" ? [
        { objectID: "123", title: "Multi tenant SaaS architecture", url: discussion.url, points: 20, num_comments: 4, created_at_i: recent },
        { objectID: "456", title: "Multi tenant SaaS architecture", url: "https://ignored.example", points: 2, num_comments: 0, created_at_i: recent },
        { objectID: "789", title: "Unrelated event", points: 90, num_comments: 30, created_at_i: recent },
        { objectID: "101", title: "Multi tenant SaaS architecture", points: 100, num_comments: 20, created_at_i: recent - 31 * 86_400 },
      ] : [] });
    });
    const result = await discoverTemplates(now, request as typeof fetch);
    expect(result.failedFeeds).toBe(0);
    expect(result.entries).toHaveLength(1);
    expect(result.entries[0]).toMatchObject({
      signalScore: 28,
      refreshedAt: now.toISOString(),
      sources: [expect.anything(), { url: discussion.url, discussionUrl: "https://news.ycombinator.com/item?id=123" }],
    });
  });

  it("rotates new themes within the daily feed budget", async () => {
    const request = vi.fn(async (input: URL | RequestInfo) => {
      const url = new URL(String(input));
      return url.hostname === "dev.to" ? Response.json([]) : Response.json({ hits: [] });
    });
    await discoverTemplates(now, request as typeof fetch);
    expect(request).toHaveBeenCalledTimes(12);
    const themes = request.mock.calls.map(([url]) => new URL(String(url)).searchParams.get("query"));
    expect(themes).toContain("multi tenant SaaS");
    request.mockClear();
    await discoverTemplates(new Date(now.getTime() + 86_400_000), request as typeof fetch);
    const tomorrowThemes = request.mock.calls.map(([url]) => new URL(String(url)).searchParams.get("query"));
    expect(tomorrowThemes).toContain("multi tenant SaaS");
    expect(tomorrowThemes).not.toEqual(themes);
  });

  it("reports when discovery is unavailable", async () => {
    await expect(discoverTemplates(now, vi.fn().mockResolvedValue(new Response(null, { status: 503 })))).rejects.toThrow("All template discovery feeds failed.");
  });
});
