import { caseStudies } from "@/lib/case-studies/catalog";
import { buildCaseStudyTemplate, caseStudyNotes } from "@/lib/case-studies/model";
import { patternNotes, patternTemplate } from "@/lib/system-design/artifact";
import { getPatternRevision } from "@/lib/system-design/catalog";
import type { DiagramTemplate } from "@/lib/domain/templates";
import type { DesignPattern } from "@/lib/system-design/model";
import { componentDesign, componentNotes, isReferenceDesign, referenceOrigin, referenceView } from "./architecture";

export function findReference(templateId: string) {
  if (!isReferenceDesign(templateId)) return;
  const [kind, slug, revision] = referenceOrigin(templateId).split("/");
  if (kind === "system-design") {
    const pattern = getPatternRevision(slug, Number(revision?.slice(1)));
    if (pattern) return { template: patternTemplate(pattern), document: patternNotes(pattern), pattern };
  }
  if (kind === "case-study") {
    const study = caseStudies.find(({ id }) => id === slug);
    const feature = study?.features[Number(revision)];
    if (study && (revision === undefined || feature)) return { template: buildCaseStudyTemplate(study, feature), document: caseStudyNotes(study, feature) };
  }
}

export type ProjectReference = { template: DiagramTemplate; document: string; pattern?: DesignPattern };

export function referenceForProject(templateId: string): ProjectReference | undefined {
  const reference = findReference(templateId);
  if (!reference || referenceView(templateId) === "highLevel") return reference;
  const template = componentDesign(reference.template).template;
  return { template, document: [reference.document, componentNotes(template.diagram.nodes)].filter(Boolean).join("\n\n") };
}
