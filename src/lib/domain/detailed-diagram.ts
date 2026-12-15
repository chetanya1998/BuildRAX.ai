import { compileArchitectureIR } from "@/lib/architecture-ir/compiler";
import { componentViewIR, type ArchitectureIR } from "@/lib/architecture-ir/schema";
import { createConnector, createNode } from "./factory";
import { diagramSchema, type Diagram } from "./schema";
import { implementationFor } from "@/lib/reference-design/implementations";

// Expand the displayed graph only. The signed architecture stays intact.
export function detailedDiagram(source: Diagram, ir?: ArchitectureIR): Diagram {
  if (ir?.componentDesign) {
    return compileArchitectureIR(componentViewIR(ir), {id: source.id, now: source.createdAt, theme: source.theme});
  }
  // Older drafts and offline templates predate explicit component graphs.
  const nodes: Diagram["nodes"] = [];
  const internal: Diagram["connectors"] = [];
  const exits = new Map<string, string>();
  const ids = new Set([...source.nodes, ...source.connectors].map((item) => item.id));
  const capacity = Math.min(100 - source.nodes.length, 200 - source.connectors.length);
  for (const [index, role] of source.nodes.entries()) {
    const x = role.position.x * 2.3;
    const y = role.position.y * 1.45;
    nodes.push({ ...role, position: { x, y } });
    const inferred = implementationFor(role)?.part;
    const operation = role.responsibilities[0] || inferred?.name;
    const outcome = role.responsibilities[1] || inferred?.role || role.description;
    if (!operation || internal.length >= capacity) continue;
    let id = "operation-" + index;
    while (ids.has(id) || ids.has("inside-" + id)) id += "-";
    const child = createNode(role.semanticType, id, operation.slice(0, 120), x + role.dimensions.width + 86, y);
    nodes.push({ ...child, description: outcome, responsibilities: [outcome.slice(0, 180)].filter(Boolean) });
    internal.push({ ...createConnector("inside-" + id, role.id, id, "control-plane", operation.slice(0, 120)), style: "dotted", retryPolicy: "" });
    exits.set(role.id, id);
  }
  const connectors = source.connectors.map((edge) => ({ ...edge, source: exits.get(edge.source) ?? edge.source }));
  return diagramSchema.parse({ ...source, nodes, connectors: [...internal, ...connectors] });
}
