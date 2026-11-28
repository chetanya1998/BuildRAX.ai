import { describe, expect, it } from "vitest";
import { catalogByType } from "@/lib/domain/catalog";
import { caseStudies, featuredCaseStudies } from "./catalog";
import { buildCaseStudyTemplate, caseStudyNotes } from "./model";

describe("product architecture case studies", () => {
  it("has twenty unique studies and four featured previews", () => {
    expect(caseStudies).toHaveLength(20);
    expect(new Set(caseStudies.map(({ id }) => id)).size).toBe(20);
    expect(featuredCaseStudies.map(({ name }) => name)).toEqual(["Uber", "Airbnb", "Zomato", "Dropbox"]);
  });

  it.each(caseStudies)("builds an editable $name canvas and a focused canvas for each feature", (study) => {
    const { diagram } = buildCaseStudyTemplate(study);
    const nodes = new Set(diagram.nodes.map(({ id }) => id));
    expect(diagram.nodes).toHaveLength(nodes.size);
    expect(new Set(diagram.connectors.flatMap(({ source, target }) => [source, target]))).toEqual(nodes);
    expect(study.sources.length).toBeGreaterThanOrEqual(2);
    expect(study.features.length).toBeGreaterThanOrEqual(4);
    for (const [, semanticType] of study.columns.flat()) expect(catalogByType.has(semanticType)).toBe(true);

    for (const feature of study.features) {
      const [, , output, handoffs] = feature;
      const active = new Set(handoffs.flatMap(([from, to]) => [from, to]));
      const { diagram: detail } = buildCaseStudyTemplate(study, feature);
      expect(new Set(detail.nodes.map(({ id }) => id))).toEqual(active);
      expect(detail.connectors.length).toBeGreaterThanOrEqual(2);
      expect(caseStudyNotes(study, feature)).toContain(output);
    }
  });
});
