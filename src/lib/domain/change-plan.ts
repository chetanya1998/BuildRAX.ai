import { diagramSchema, type ChangePlan, type Diagram } from "./schema";

export function applyArchitectureChange(diagram: Diagram, plan: ChangePlan): Diagram {
  if (diagram.version !== plan.baseVersion) throw new Error("The diagram changed. Request a fresh preview.");
  const removed = new Set(plan.removedNodeIds);
  const disconnected = new Set(plan.removedConnectorIds);
  for (const { id, source, target } of diagram.connectors) {
    if (removed.has(source) || removed.has(target)) disconnected.add(id);
  }
  const changed = new Map(plan.changedNodes.map(({ before, after }) => [before.id, after]));
  return diagramSchema.parse({
    ...diagram,
    nodes: [...diagram.nodes.filter(({ id }) => !removed.has(id)).map((node) => changed.get(node.id) ?? node), ...plan.addedNodes],
    connectors: [...diagram.connectors.filter(({ id }) => !disconnected.has(id)), ...plan.addedConnectors],
    assumptions: diagram.assumptions.map((item) => ({ ...item, affectedObjects: item.affectedObjects.filter((id) => !removed.has(id) && !disconnected.has(id)) })),
  });
}
