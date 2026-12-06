import { describe, expect, it } from "vitest";
import { architectureIRFromDiagram, materializeArchitecture, presentationFromDiagram } from "@/lib/architecture-ir/snapshot";
import { validateArchitectureIR } from "@/lib/architecture-ir/validator";
import { caseStudies } from "@/lib/case-studies/catalog";
import { buildCaseStudyTemplate } from "@/lib/case-studies/model";
import { buildFeatureFlowPreview } from "@/lib/domain/flow-preview";
import type { DiagramTemplate } from "@/lib/domain/templates";
import { patternTemplate } from "@/lib/system-design/artifact";
import { canvasPatternWalks } from "@/lib/system-design/canvas-patterns";
import { getPattern, patterns } from "@/lib/system-design/catalog";
import { componentDesign, componentEvidence, componentNotes, expandComponentPreview } from "./architecture";

function expectConnectedComponents(template: DiagramTemplate) {
  const detailed = componentDesign(template).template;
  const nodeIds = new Set(detailed.diagram.nodes.map(({ id }) => id));
  expect(detailed.diagram.nodes.length).toBeGreaterThan(template.diagram.nodes.length);
  expect(detailed.diagram.connectors.every(({ source, target }) => nodeIds.has(source) && nodeIds.has(target))).toBe(true);
  expect(detailed.diagram.connectors.filter(({ id }) => !id.startsWith("inside-")).map(({ id }) => id)).toEqual(template.diagram.connectors.map(({ id }) => id));
  return detailed;
}

describe("component architecture", () => {
  it.each(patterns.map((pattern) => [pattern.id, pattern] as const))("links implementation nodes and both authored flows for %s", (_, pattern) => {
    const detailed = expectConnectedComponents(patternTemplate(pattern));
    const validation = validateArchitectureIR(architectureIRFromDiagram(detailed.diagram));
    expect(validation.valid, JSON.stringify(validation.errors)).toBe(true);
    const walks = canvasPatternWalks(detailed.diagram, detailed.id);
    expect(walks).toHaveLength(pattern.flows.length);
    expect(walks.every(({ complete }) => complete)).toBe(true);
  });

  it.each(caseStudies.map((study) => [study.id, study] as const))("keeps the full product and every focused feature connected for %s", (_, study) => {
    const overview = buildCaseStudyTemplate(study);
    const detailed = expectConnectedComponents(overview);
    for (const feature of study.features) {
      const focused = buildCaseStudyTemplate(study, feature);
      const focusedDetail = expectConnectedComponents(focused);
      for (const [highLevel, implementation] of [[overview, detailed], [focused, focusedDetail]]) {
        const original = buildFeatureFlowPreview(highLevel.diagram, feature);
        const expanded = expandComponentPreview(implementation.diagram, original.steps);
        expect(expanded.complete).toBe(true);
        expect(expanded.steps.length).toBeGreaterThan(original.steps.length);
      }
    }
  });

  it("carries source provenance and the original failure outcome through the detailed graph", () => {
    const template = patternTemplate(getPattern("cache-aside")!);
    const detailed = componentDesign(template).template;
    const cache = detailed.diagram.nodes.find(({ id }) => id === "detail-cache")!;
    expect(componentEvidence(cache)).toMatchObject({ basis: "Inferred implementation", source: expect.stringMatching(/^https:\/\/redis\.io/) });
    const [normal, failure] = canvasPatternWalks(detailed.diagram, detailed.id);
    expect(normal.steps.some(({ to }) => to.id === cache.id)).toBe(true);
    expect(failure.steps.some(({ to }) => to.id === cache.id)).toBe(false);
    expect(failure.steps.some(({ sample }) => sample?.output === "Cache unavailable")).toBe(true);
  });

  it("retains attributed company evidence after rendering the editable IR", () => {
    const diagram = componentDesign(patternTemplate(getPattern("cache-aside")!)).template.diagram;
    const materialized = materializeArchitecture(architectureIRFromDiagram(diagram), presentationFromDiagram(diagram), { id: diagram.id, version: diagram.version });
    expect(componentNotes(materialized.nodes)).toContain("Inferred implementation");
    const notion = componentDesign(buildCaseStudyTemplate(caseStudies.find(({ id }) => id === "notion")!)).template.diagram;
    const local = notion.nodes.find(({ id }) => id === "local")!;
    expect(local.technology).toBe("SQLite");
    expect(componentEvidence(local)).toMatchObject({ basis: "Publicly documented", source: expect.stringContaining("notion.com/blog/") });
    expect(componentEvidence({ ...local, technology: "IndexedDB" })).toBeUndefined();
  });
});
