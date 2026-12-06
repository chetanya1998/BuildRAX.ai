import { z } from "zod";
import { catalogByType } from "@/lib/domain/catalog";
import { createConnector, createNode } from "@/lib/domain/factory";
import { applyArchitectureChange } from "@/lib/domain/change-plan";
import { validateConnection } from "@/lib/domain/compatibility";
import { changePlanSchema, connectorTypeSchema, type Diagram } from "@/lib/domain/schema";
import { AIOutputError } from "./errors";

export const editProposalSchema = z.object({
  explanation: z.string(),
  add: z.array(z.object({ key: z.string(), type: z.string(), name: z.string(), description: z.string() }).strict()).max(12),
  update: z.array(z.object({ id: z.string(), name: z.string().nullable(), description: z.string().nullable(), technology: z.string().nullable() }).strict()).max(20),
  remove: z.array(z.string()).max(20),
  connect: z.array(z.object({ from: z.string(), to: z.string(), type: connectorTypeSchema, label: z.string() }).strict()).max(30),
  disconnect: z.array(z.string()).max(40),
}).strict();

export function compileEditProposal(diagram: Diagram, proposal: z.infer<typeof editProposalSchema>) {
  const nodes = new Map(diagram.nodes.map((node) => [node.id, node]));
  const removed = new Set(proposal.remove);
  const disconnected = new Set(proposal.disconnect);
  if ([...removed].some((id) => !nodes.has(id)) || [...disconnected].some((id) => !diagram.connectors.some((edge) => edge.id === id))) throw new AIOutputError();
  const origin = Math.max(0, ...diagram.nodes.map(({ position, dimensions }) => position.x + dimensions.width), ...diagram.primitives.map(({ position, dimensions }) => position.x + dimensions.width));
  const addedNodes = proposal.add.map(({ key, type, name, description }, index) => {
    if (!catalogByType.has(type) || nodes.has(key)) throw new AIOutputError();
    const node = { ...createNode(type, crypto.randomUUID(), name, origin + 150 + Math.floor(index / 4) * 290, (index % 4) * 155), description };
    nodes.set(key, node);
    return node;
  });
  const changed = new Set<string>();
  const changedNodes = proposal.update.map(({ id, name, description, technology }) => {
    const before = diagram.nodes.find((node) => node.id === id);
    if (!before || removed.has(id) || changed.has(id)) throw new AIOutputError();
    changed.add(id);
    return { before, after: { ...before, name: name ?? before.name, description: description ?? before.description, technology: technology ?? before.technology } };
  });
  const addedConnectors = proposal.connect.map(({ from, to, type, label }) => {
    const source = nodes.get(from);
    const target = nodes.get(to);
    if (!source || !target || removed.has(from) || removed.has(to) || !validateConnection(source, target, type).valid) throw new AIOutputError();
    return { ...createConnector(crypto.randomUUID(), source.id, target.id, type, label), dataClassification: "unspecified" as const };
  });
  const plan = changePlanSchema.parse({ schemaVersion: "1.0.0", baseVersion: diagram.version, addedNodes, changedNodes, removedNodeIds: [...removed], addedConnectors, removedConnectorIds: [...disconnected], warnings: [] });
  applyArchitectureChange(diagram, plan);
  return plan;
}
