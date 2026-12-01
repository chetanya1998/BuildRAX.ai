import { catalogByType } from "@/lib/domain/catalog";
import { corePatterns } from "./core-patterns";
import { messagingPatterns } from "./messaging-patterns";
import { recentPatterns } from "./recent-patterns";
import { servicePatterns } from "./service-patterns";
import { streamingPatterns } from "./streaming-patterns";
import type { DesignPattern } from "./model";

const revisions = [...corePatterns, ...messagingPatterns, ...servicePatterns, ...streamingPatterns, ...recentPatterns];
const byId = new Map<string, DesignPattern>();
for (const pattern of revisions) {
  if (pattern.version > (byId.get(pattern.id)?.version ?? 0)) byId.set(pattern.id, pattern);
}
export const patterns = [...byId.values()];
export const getPattern = (id: string) => byId.get(id);
export const getPatternRevision = (id: string, version: number) => revisions.find((pattern) => pattern.id === id && pattern.version === version);
export const featuredPatterns = [getPattern("idempotent-receiver")!, getPattern("queue-load-leveling")!, getPattern("cache-aside")!];
const commonSearchTerms: Record<string, string> = {
  "idempotent-receiver": "avoid duplicate charges double payment deduplication",
  "queue-load-leveling": "handle traffic spikes protect slow jobs smooth load",
  "cache-aside": "speed up database reads cache hit cache miss",
};

export function patternSearchText(pattern: DesignPattern) {
  const types = pattern.nodes.map(([, type, label]) => `${type} ${catalogByType.get(type)?.name ?? ""} ${label}`);
  return [pattern.name, pattern.question, pattern.summary, commonSearchTerms[pattern.id], ...types].join(" ").toLowerCase();
}

export type PatternCardInfo = Pick<DesignPattern, "id" | "name" | "category" | "question" | "summary" | "level"> & {
  components: string[];
  searchText: string;
};

export const patternCards: PatternCardInfo[] = patterns.map(({ id, name, category, question, summary, level, nodes }) => ({
  id, name, category, question, summary, level,
  components: [...new Set(nodes.map(([, type]) => type))],
  searchText: patternSearchText(byId.get(id)!),
}));
