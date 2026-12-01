import { createConnector, createNode } from "@/lib/domain/factory";
import type { FlowPreviewStep } from "@/lib/domain/flow-preview";
import { diagramSchema, type ArchitectureNode, type Diagram } from "@/lib/domain/schema";
import type { DiagramTemplate } from "@/lib/domain/templates";
import { documented, implementationFor, inferred, publishedComponents } from "./implementations";

export type ReferenceViews = { highLevel: string; components: string };
export type ReferenceView = keyof ReferenceViews;
export const viewNames: Record<ReferenceView, string> = { highLevel: "High-level design", components: "Component design" };
const componentSuffix = "/components";
const partId = (prefix: string, roleId: string, index: number) => `${prefix}-${roleId}${index ? `-part-${index + 1}` : ""}`;

export function referenceOrigin(id = "") {
  return id.endsWith(componentSuffix) ? id.slice(0, -componentSuffix.length) : id;
}

export function referenceView(id?: string): ReferenceView {
  return id?.endsWith(componentSuffix) ? "components" : "highLevel";
}

export function isReferenceDesign(id?: string) {
  return /^(system-design\/[a-z0-9-]+\/v\d+|case-study\/[a-z0-9-]+(?:\/\d+)?)$/.test(referenceOrigin(id));
}

export function componentEvidence(node: ArchitectureNode) {
  const [basis, explanation, sourceTechnology] = node.responsibilities;
  if (basis !== documented && basis !== inferred) return;
  if (sourceTechnology && sourceTechnology !== node.technology) return;
  const source = node.description.match(/\nSource: (https:\/\/\S+)$/)?.[1];
  return { basis, explanation, source };
}

function annotate(node: ArchitectureNode, technology: string, basis: string, explanation: string, source?: string): ArchitectureNode {
  return {
    ...node, technology,
    description: source ? `${explanation}\nSource: ${source}` : explanation,
    responsibilities: technology ? [basis, explanation, technology] : [basis, explanation],
  };
}

export function componentDesign(highLevel: DiagramTemplate) {
  const [kind, slug] = highLevel.id.split("/");
  const caseStudy = kind === "case-study";
  const published = kind === "case-study" ? publishedComponents[slug] : undefined;
  const extraEdges: Diagram["connectors"] = [];
  const lastPart = new Map<string, string>();
  const rowScale = Math.max(1.35, ...Object.values(published ?? {}).map(({ parts }) => (parts?.length ?? 0) * .85));
  const groups = highLevel.diagram.nodes.map((role) => {
    const implementation = implementationFor(role);
    const evidence = published?.[role.id];
    const x = role.position.x * 1.85;
    const y = role.position.y * rowScale;
    const anchor = { ...role, position: { x, y }, dimensions: { width: 248, height: 112 } };
    const primary = evidence && !evidence.partOnly ? annotate(anchor, evidence.technology, documented, evidence.claim, evidence.source)
      : caseStudy ? annotate(anchor, "", inferred, role.description)
      : implementation ? annotate(anchor, implementation.technology, inferred, `${role.name} can use ${implementation.technology} for this role.`, implementation.source)
      : anchor;
    const parts = evidence?.parts ?? (implementation?.part ? [implementation.part] : []);
    const reference = evidence?.parts ? evidence : implementation;
    const nodes = [primary];
    if (reference) parts.forEach((part, index) => {
      const id = partId("detail", role.id, index);
      const child = createNode(part.semanticType ?? role.semanticType, id, part.name, x + 302, y + index * 142);
      const cite = !!evidence?.parts || !caseStudy;
      nodes.push(annotate({ ...child, dimensions: anchor.dimensions }, cite ? part.technology ?? reference.technology : "", evidence?.parts ? documented : inferred, part.role, cite ? reference.source : undefined));
      extraEdges.push({
        ...createConnector(partId("inside", role.id, index), nodes[index].id, id, part.connection, "Internal processing"),
        retryPolicy: "", dataClassification: "unspecified", style: "dotted",
      });
      lastPart.set(role.id, id);
    });
    return { role, nodes };
  });
  const id = `${highLevel.id}${componentSuffix}`;
  const name = `${highLevel.name} · Component design`;
  const connectors = highLevel.diagram.connectors.map((edge) => edge.direction === "unidirectional" && lastPart.has(edge.source)
    ? { ...edge, source: lastPart.get(edge.source)! }
    : edge);
  const diagram = diagramSchema.parse({ ...highLevel.diagram, id, title: name, nodes: groups.flatMap(({ nodes }) => nodes), connectors: [...connectors, ...extraEdges] });
  return { template: { ...highLevel, id, name, diagram }, groups };
}

export function componentNotes(nodes: Diagram["nodes"], product = false) {
  const references = nodes.flatMap((node) => {
    const evidence = componentEvidence(node);
    return evidence?.source && (!product || evidence.basis === documented)
      ? [`- **${node.name} · ${node.technology}** (${evidence.basis}). ${evidence.explanation} [Source](${evidence.source})`]
      : [];
  });
  return references.length ? ["## Component design references", ...references].join("\n") : "";
}

export function expandComponentPreview(diagram: Pick<Diagram, "nodes" | "connectors">, original: FlowPreviewStep[]) {
  const nodes = new Map(diagram.nodes.map((node) => [node.id, node]));
  const edges = new Map(diagram.connectors.map((edge) => [edge.id, edge]));
  const visited = new Set<string>();
  const steps: FlowPreviewStep[] = [];
  const processed = new Set<string>();
  let complete = true;
  function push(step: FlowPreviewStep) {
    steps.push(step);
    if (step.arc) visited.add(step.arc.from.id);
    visited.add(step.to.id);
  }
  function internalSteps(roleId: string, sample?: FlowPreviewStep["sample"]) {
    if (processed.has(roleId)) return;
    processed.add(roleId);
    const unavailable = sample && /^(?:(?:a |the )?[a-z ]+ )?(?:offline|unavailable)$/i.test(sample.output);
    if (unavailable) return;
    let from = nodes.get(roleId);
    for (let index = 0; from; index++) {
      const to = nodes.get(partId("detail", roleId, index));
      const connector = edges.get(partId("inside", roleId, index));
      if (!to && !connector) break;
      if (!to || !connector || connector.source !== from.id || connector.target !== to.id) { complete = false; break; }
      const explanation = componentEvidence(to)?.explanation || "Handle the work handed off by the previous component.";
      push({ to, arc: { from, to, connector, reverse: false }, sample: {
        explanation,
        input: index === 0 && sample?.input ? sample.input : `The request received by ${from.name} for this action.`,
        output: sample?.output ?? `${to.name} prepares the result or reports a failure.`,
      } });
      from = to;
    }
  }
  for (const step of original) {
    const anchor = nodes.get(step.to.id);
    if (!anchor) { complete = false; continue; }
    if (!step.arc) { push({ ...step, to: anchor }); continue; }
    const { from: previous, reverse } = step.arc;
    const connector = edges.get(step.arc.connector.id);
    const from = connector && nodes.get(reverse ? connector.target : connector.source);
    const to = connector && nodes.get(reverse ? connector.source : connector.target);
    if (!connector || !from || to?.id !== anchor.id || connector.type !== step.arc.connector.type
      || (from.id !== previous.id && from.id !== partId("detail", previous.id, 0) && !from.id.startsWith(`detail-${previous.id}-part-`))
      || (reverse && connector.direction !== "bidirectional")) { complete = false; continue; }
    internalSteps(previous.id, step.sample && { ...step.sample, output: "The next handoff is ready to send." });
    push({ ...step, to, arc: { from, to, connector, reverse } });
    processed.delete(anchor.id);
    internalSteps(anchor.id, step.sample);
  }
  return { steps, covered: visited.size, complete };
}
