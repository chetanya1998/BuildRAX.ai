import type { Connector } from "@/lib/domain/schema";

export const categories = [
  ["apis", "APIs and traffic"],
  ["data", "Caching and data scale"],
  ["messaging", "Queues and messaging"],
  ["workflows", "Transactions and workflows"],
  ["reliability", "Reliability and recovery"],
  ["services", "Service boundaries and migration"],
  ["identity", "Identity and SaaS tenancy"],
  ["streaming", "Streaming and synchronization"],
  ["infrastructure", "AI and platform infrastructure"],
] as const;

export type PatternCategory = (typeof categories)[number][0];
export type PatternSource = readonly [title: string, url: string];
export type PatternNode = readonly [id: string, type: string, name: string];
export type PatternStep = readonly [from: string, to: string, type: Connector["type"], action: string, output: string];
export type PatternFlow = { title: string; input: string; steps: readonly PatternStep[]; result: string };
export type DesignPattern = {
  id: string;
  name: string;
  category: PatternCategory;
  question: string;
  summary: string;
  tradeoff: string;
  level: "Foundational" | "Advanced";
  version: number;
  nodes: readonly PatternNode[];
  flows: readonly [PatternFlow, PatternFlow];
  source: PatternSource;
  discussion?: PatternSource;
  discoveryTerms?: readonly string[];
};

export const categoryLabel = (key: PatternCategory) => categories.find(([id]) => id === key)![1];
export const az = (path: string): PatternSource => ["Microsoft Azure Architecture Center", `https://learn.microsoft.com/en-us/azure/architecture/patterns/${path}`];
export const aws = (path: string): PatternSource => ["AWS Prescriptive Guidance", `https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/${path}.html`];
export const eip = (path: string): PatternSource => ["Enterprise Integration Patterns", `https://www.enterpriseintegrationpatterns.com/patterns/messaging/${path}.html`];
export const http = "http-rest";
export const sql = "database-read-write";
export const task = "async-message";
export const event = "event-stream";
export const control = "control-plane";
export const object = "object-transfer";

export function matchesPattern(searchText: string, query: string) {
  return query.toLowerCase().match(/[a-z0-9]+/g)?.every((term) => searchText.includes(term)) ?? true;
}

export function flow(title: string, input: string, steps: readonly PatternStep[], result: string): PatternFlow {
  return { title, input, steps, result };
}
