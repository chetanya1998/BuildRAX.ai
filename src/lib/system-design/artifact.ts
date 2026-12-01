import { createConnector, createDiagram, createNode } from "@/lib/domain/factory";
import { diagramSchema, type Connector, type Diagram } from "@/lib/domain/schema";
import type { DiagramTemplate } from "@/lib/domain/templates";
import { categoryLabel, type DesignPattern, type PatternStep } from "./model";

export function patternRef(pattern: DesignPattern) {
  return `system-design/${pattern.id}/v${pattern.version}`;
}

export function patternEdgeId([from, to, type]: PatternStep) {
  return `${from}-${to}-${type}`;
}

export function patternTemplate(pattern: DesignPattern): DiagramTemplate {
  const nodes = pattern.nodes.map(([id, type, name], index) => createNode(type, id, name, index % 3 * 330, Math.floor(index / 3) * 190));
  const edges = new Map<string, Connector>();
  for (const scene of pattern.flows) {
    for (const step of scene.steps) {
      const [from, to, type, action] = step;
      const id = patternEdgeId(step);
      if (!edges.has(id)) {
        const connector = createConnector(id, from, to, type, action.slice(0, 120));
        if (pattern.id === "valet-key" && type === "object-transfer") {
          connector.authentication = "Short-lived, object-scoped signed URL";
          connector.encryption = "TLS";
        }
        edges.set(id, { ...connector, retryPolicy: "", dataClassification: "unspecified" });
      }
    }
  }
  const diagram = createDiagram(pattern.name, nodes, [...edges.values()]);
  diagram.id = patternRef(pattern);
  return { id: diagram.id, name: pattern.name, description: pattern.summary, category: categoryLabel(pattern.category), diagram: diagramSchema.parse(diagram) };
}

export function patternNotes(pattern: DesignPattern) {
  const names = new Map(pattern.nodes.map(([id, , name]) => [id, name]));
  return [
    `## Pattern reference · ${pattern.name} (v${pattern.version})`, pattern.summary,
    `[BuildRAX pattern page](/system-design/${pattern.id})`,
    "### Flows", "These are illustrative inputs and results to use as acceptance checks.",
    ...pattern.flows.flatMap((flow) => [
      `#### ${flow.title}`, `**Example input** ${flow.input}`,
      flow.steps.map(([from, to, , action, output], index) => `${index + 1}. ${names.get(from)} → ${names.get(to)}. ${action} **Result** ${output}`).join("\n"),
      `**Expected result** ${flow.result}`,
    ]),
    "### Design trade-off", pattern.tradeoff,
    "### Source", `${pattern.source[0]}\n${pattern.source[1]}`,
  ].join("\n\n");
}

export function insertPattern(diagram: Diagram, pattern: DesignPattern, instanceId: string) {
  const prefix = `pd_${pattern.id}_v${pattern.version}_${instanceId}_`;
  return insertTemplateGraph(diagram, patternTemplate(pattern).diagram, prefix);
}

export function insertTemplateGraph(diagram: Diagram, template: Diagram, prefix: string) {
  const xOffset = [...diagram.nodes, ...diagram.primitives].reduce((right, node) => Math.max(right, node.position.x + node.dimensions.width), 0);
  const nodes = template.nodes.map((node) => ({ ...node, id: prefix + node.id, position: { x: node.position.x + (xOffset ? xOffset + 180 : 0), y: node.position.y } }));
  const connectors = template.connectors.map((edge) => ({ ...edge, id: prefix + edge.id, source: prefix + edge.source, target: prefix + edge.target }));
  return diagramSchema.parse({ ...diagram, nodes: [...diagram.nodes, ...nodes], connectors: [...diagram.connectors, ...connectors] });
}
