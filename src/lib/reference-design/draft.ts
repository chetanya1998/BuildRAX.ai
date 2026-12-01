import { architectureIRFromDiagram, presentationFromDiagram } from "@/lib/architecture-ir/snapshot";
import type { DiagramTemplate } from "@/lib/domain/templates";
import { linkDraftView, loadDraft, saveDraft, saveDraftPair, type DraftRecord } from "@/lib/storage/drafts";
import { componentDesign, componentNotes, isReferenceDesign, type ReferenceView, type ReferenceViews } from "./architecture";

function fromTemplate(template: DiagramTemplate, document?: string): DraftRecord {
  const diagram = structuredClone(template.diagram);
  const now = new Date().toISOString();
  Object.assign(diagram, { id: crypto.randomUUID(), createdAt: now, updatedAt: now, version: 1 });
  const ir = architectureIRFromDiagram(diagram, undefined, "deterministic-template");
  ir.intent.summary = template.description;
  ir.provenance.templateId = template.id;
  const architecture = { ir, irVersion: 1, presentation: presentationFromDiagram(diagram) };
  return { id: diagram.id, diagram, architecture, document, prompt: template.description, status: "ready", createdAt: now, updatedAt: now };
}

export async function createTemplateDraft(template: DiagramTemplate, document?: string, view: ReferenceView = "highLevel") {
  const highLevel = fromTemplate(template, document);
  if (!isReferenceDesign(template.id)) {
    await saveDraft(highLevel);
    return highLevel.id;
  }
  const design = componentDesign(template).template;
  const componentDocument = [document, componentNotes(design.diagram.nodes)].filter(Boolean).join("\n\n");
  const components = fromTemplate(design, componentDocument);
  const referenceViews: ReferenceViews = { highLevel: highLevel.id, components: components.id };
  await saveDraftPair({ ...highLevel, referenceViews }, { ...components, referenceViews });
  return referenceViews[view];
}

export async function openReferenceView(templateId: string, diagramId: string, view: ReferenceView, linked?: ReferenceViews) {
  const otherId = linked?.[view];
  if (otherId && await loadDraft(otherId)) return otherId;
  const { findReference } = await import("./library");
  const reference = findReference(templateId);
  if (!reference) throw new Error("Reference unavailable.");
  const { template, document } = reference;
  const target = view === "components" ? componentDesign(template).template : template;
  const next = fromTemplate(target, view === "components" ? document + "\n\n" + componentNotes(target.diagram.nodes) : document);
  return await linkDraftView(diagramId, next, view) ?? createTemplateDraft(template, document, view);
}
