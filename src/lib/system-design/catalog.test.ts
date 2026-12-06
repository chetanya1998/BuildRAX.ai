import { describe, expect, it } from "vitest";
import { architectureIRFromDiagram } from "@/lib/architecture-ir/snapshot";
import { validateArchitectureIR } from "@/lib/architecture-ir/validator";
import { catalogByType } from "@/lib/domain/catalog";
import { insertPattern, patternNotes, patternTemplate } from "./artifact";
import { canvasPatternNotes, canvasPatternWalks } from "./canvas-patterns";
import { getPattern, getPatternRevision, patternCards, patterns } from "./catalog";
import { matchesPattern } from "./model";

const instance = "30b57bb6-5842-408b-b2d2-6b86d8648ccc";

describe("system design library", () => {
  it("publishes 48 foundational catalog entries and ten first-refresh entries", () => {
    expect(patterns).toHaveLength(58);
    expect(new Set(patterns.map((entry) => entry.id)).size).toBe(58);
    expect(patterns.filter(({ category }) => category === "infrastructure")).toHaveLength(10);
    expect(patternCards.filter(({ searchText }) => matchesPattern(searchText, "stop charging twice")).map(({ id }) => id)).toContain("idempotent-receiver");
    expect(getPatternRevision("cache-aside", 1)).toBe(getPattern("cache-aside"));
    expect(getPatternRevision("cache-aside", 2)).toBeUndefined();
  });

  it.each(patterns.map((entry) => [entry.id, entry] as const))("validates the editable graph and both flows for %s", (_, entry) => {
    for (const [, type] of entry.nodes) expect(catalogByType.has(type)).toBe(true);
    const template = patternTemplate(entry);
    const validation = validateArchitectureIR(architectureIRFromDiagram(template.diagram));
    expect(validation.valid, JSON.stringify(validation)).toBe(true);
    expect(canvasPatternWalks(template.diagram, template.id).map(({ complete }) => complete)).toEqual([true, true]);
    expect(patternNotes(entry)).toContain(entry.source[1]);
    expect(entry.source[1]).toMatch(/^https:\/\//);
  });

  it("attaches stable walkthroughs and source notes to an inserted pattern", () => {
    const original = patternTemplate(getPattern("gateway-routing")!).diagram;
    const added = insertPattern(original, getPattern("cache-aside")!, instance);
    expect(added.nodes.slice(0, original.nodes.length)).toEqual(original.nodes);
    expect(added.nodes.at(-1)?.position.x).toBeGreaterThan(Math.max(...original.nodes.map((node) => node.position.x + node.dimensions.width)));
    expect(canvasPatternWalks(added).map(({ complete }) => complete)).toEqual([true, true]);
    expect(canvasPatternNotes(added.nodes)).toContain("Cache-Aside (v1)");
    expect(canvasPatternWalks({ ...added, connectors: original.connectors }).every(({ complete }) => !complete)).toBe(true);
    expect(canvasPatternNotes(original.nodes)).toBe("");
  });
});
