import { describe, expect, it } from "vitest";
import { catalogByType } from "@/lib/domain/catalog";
import { validateConnectorReferences } from "@/lib/domain/compatibility";
import { componentDesign, componentEvidence } from "@/lib/reference-design/architecture";
import { caseStudies, featuredCaseStudies } from "./catalog";
import { buildCaseStudyTemplate, caseStudyNotes } from "./model";
import { caseDesignHighlights } from "./design-highlights";

describe("product architecture case studies", () => {
  it("allows product diagrams to be saved as editable architectures", () => {
    const failures = caseStudies.flatMap((study) => {
      const overview = buildCaseStudyTemplate(study);
      return [overview, componentDesign(overview).template].flatMap(({ diagram: { nodes, connectors } }) =>
        connectors.filter((link) => !validateConnectorReferences(link, nodes).valid).map((link) =>
          [study.id, nodes.find(({ id }) => id === link.source)?.semanticType, link.type, nodes.find(({ id }) => id === link.target)?.semanticType].join(" · ")));
    });
    expect(failures).toEqual([]);
  });

  it("uses product publications for evidence and keeps modeled components provider-neutral", () => {
    const uber = caseStudies.find(({ id }) => id === "uber")!;
    const { diagram } = componentDesign(buildCaseStudyTemplate(uber)).template;
    expect(componentEvidence(diagram.nodes.find(({ id }) => id === "driver")!)?.source).toContain("uber.com");
    expect(diagram.nodes.find(({ id }) => id === "location")?.technology).toBe("");
    expect(componentEvidence(diagram.nodes.find(({ id }) => id === "detail-location")!)?.source).toBeUndefined();
  });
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
    const highlights = caseDesignHighlights(study);
    expect(highlights).toHaveLength(2);
    for (const item of highlights) {
      expect(item.source?.[1]).toMatch(/^https:\/\//);
      expect(item.takeaway.length).toBeGreaterThan(25);
      expect(caseStudyNotes(study)).toContain(item.title);
    }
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
