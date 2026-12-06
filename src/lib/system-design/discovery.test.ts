import { expect, it, vi } from "vitest";
import { discoverPatternDiscussions } from "./discovery";

it("curates qualifying discussions separately from unpublished candidates", async () => {
  const now = new Date("2026-11-30T00:00:00.000Z");
  const created_at_i = now.getTime() / 1_000 - 3_600;
  const request = vi.fn(async (url: URL) => Response.json(url.hostname === "dev.to" ? [
    { title: "A better way to track system dependencies", url: "https://dev.to/dev/dependencies", public_reactions_count: 43, comments_count: 4, published_at: new Date(created_at_i * 1_000).toISOString() },
    { title: "Durable execution and deceptive URLs", url: "https://dev.to.attacker.example/fake", public_reactions_count: 63, comments_count: 8, published_at: new Date(created_at_i * 1_000).toISOString() },
  ] : { hits: [
    { objectID: "123", title: "Lessons from database branching in CI", points: 45, num_comments: 20, created_at_i },
    { objectID: "456", title: "Durable execution is useful", points: 9, num_comments: 1, created_at_i },
    { objectID: "789", title: "Git storage architecture", points: 500, num_comments: 90, created_at_i: created_at_i - 31 * 86_400 },
  ] }));
  const result = await discoverPatternDiscussions(now, request as typeof fetch);
  expect(result.discussions).toEqual([expect.objectContaining({ patternId: "preview-database-branches", url: "https://news.ycombinator.com/item?id=123" })]);
  expect(result.candidates).toEqual([expect.objectContaining({ url: "https://dev.to/dev/dependencies" })]);
});
