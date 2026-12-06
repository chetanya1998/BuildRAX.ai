import type { FlowPreviewStep } from "@/lib/domain/flow-preview";
import type { Diagram } from "@/lib/domain/schema";
import { expandComponentPreview, referenceOrigin, referenceView } from "@/lib/reference-design/architecture";
import { patternEdgeId, patternNotes, patternTemplate } from "./artifact";
import { getPatternRevision } from "./catalog";
import type { DesignPattern, PatternFlow } from "./model";

type Instance = { prefix: string; pattern: DesignPattern };
type Walkthrough = { id: string; title: string; flow: PatternFlow; complete: boolean; steps: FlowPreviewStep[]; covered: number };
const standalone = /^system-design\/([a-z0-9-]+)\/v(\d+)$/;
const inserted = /^pd_([a-z0-9-]+)_v(\d+)_[0-9a-f-]{36}_/;

function patternInstances(nodes: Diagram["nodes"], templateId?: string) {
  const instances = new Map<string, Instance>();
  function add(match: RegExpMatchArray, prefix: string) {
    const pattern = getPatternRevision(match[1], Number(match[2]));
    if (pattern) instances.set(prefix, { prefix, pattern });
  }
  const initial = referenceOrigin(templateId).match(standalone);
  if (initial) add(initial, "");
  for (const node of nodes) {
    const match = node.id.match(inserted);
    if (match && !instances.has(match[0])) add(match, match[0]);
  }
  return [...instances.values()];
}

export function canvasPatternNotes(nodes: Diagram["nodes"], templateId?: string) {
  const distinct = new Map(patternInstances(nodes, templateId).map(({ pattern }) => [`${pattern.id}/v${pattern.version}`, pattern]));
  return [...distinct.values()].map(patternNotes).join("\n\n");
}

export function canvasPatternWalks({ nodes, connectors }: Pick<Diagram, "nodes" | "connectors">, templateId?: string): Walkthrough[] {
  const byNode = new Map(nodes.map((node) => [node.id, node]));
  const byEdge = new Map(connectors.map((edge) => [edge.id, edge]));
  return patternInstances(nodes, templateId).flatMap(({ pattern, prefix }, instanceIndex, all) => {
    if (!prefix && referenceView(templateId) === "components") {
      const original = canvasPatternWalks(patternTemplate(pattern).diagram, referenceOrigin(templateId));
      return original.map((walk) => ({ ...walk, ...expandComponentPreview({ nodes, connectors }, walk.steps) }));
    }
    return pattern.flows.map((flow, index) => {
      const visited = new Set<string>();
      let previous: { to: string; output: string } | undefined;
      const steps = flow.steps.flatMap((step): FlowPreviewStep[] => {
        const from = byNode.get(prefix + step[0]);
        const to = byNode.get(prefix + step[1]);
        const connector = byEdge.get(prefix + patternEdgeId(step));
        if (!from || !to || !connector || connector.source !== from.id || connector.target !== to.id || connector.type !== step[2]) return [];
        const input = from.id === previous?.to ? previous.output : flow.input;
        previous = { to: to.id, output: step[4] };
        visited.add(from.id);
        visited.add(to.id);
        return [{ to, arc: { from, to, connector, reverse: false }, sample: { explanation: step[3], input, output: step[4] } }];
      });
      return { id: `${prefix}${index}`, title: all.length > 1 ? `${pattern.name} ${instanceIndex + 1} · ${flow.title}` : flow.title, flow, complete: steps.length === flow.steps.length, steps, covered: visited.size };
    });
  });
}
