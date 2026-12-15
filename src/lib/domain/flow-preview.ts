import type { ArchitectureNode, Connector, Diagram } from "./schema";
import type { StudyFeature } from "@/lib/case-studies/model";

type Arc = { from: ArchitectureNode; to: ArchitectureNode; connector: Connector; reverse: boolean };
export type FlowPreviewStep = { workflowEdge?: string; to: ArchitectureNode; arc?: Arc; revisit?: boolean; purpose?: string; sample?: { explanation: string; input: string; output: string } };

const exchange: Record<Connector["type"], {
  explain: (from: string, to: string) => string;
  input: string;
  output: string;
}> = {
  "http-rest": {
    explain: (from, to) => `${from} asks ${to} for information or requests a change.`,
    input: "Details about what the sender wants to see or change.",
    output: "The requested information or a reply about whether the change went through.",
  },
  grpc: {
    explain: (from, to) => `${from} asks ${to} to carry out a specific action.`,
    input: "The information needed to carry out the action.",
    output: "A reply with the result, which can arrive in several messages.",
  },
  websocket: {
    explain: (from, to) => `${from} sends ${to} a live update over an open connection.`,
    input: "A message about what just changed.",
    output: "An update the receiving app can use right away.",
  },
  "async-message": {
    explain: (from, to) => `${from} hands off work to ${to} so it can be picked up later.`,
    input: "A description of the work and the information needed to do it.",
    output: "The work is available for another part of the system to pick up.",
  },
  "pub-sub": {
    explain: (from, to) => `${from} sends a notice to ${to} so interested parts of the system can react.`,
    input: "A notice that something happened.",
    output: "A copy of the notice for each part that signed up to receive it.",
  },
  "event-stream": {
    explain: (from, to) => `${from} adds a record to ${to} so other parts of the system can read it later.`,
    input: "A record of what happened.",
    output: "A record that other parts of the system can read and act on.",
  },
  "database-read-write": {
    explain: (from, to) => `${from} asks ${to} to look up or save information.`,
    input: "What to look up or which information to save.",
    output: "The information the sender asked for, or confirmation that it was saved.",
  },
  cache: {
    explain: (from, to) => `${from} asks ${to} for a recently saved answer or supplies one for next time.`,
    input: "A lookup key or an answer to keep temporarily.",
    output: "A saved answer, a message that none was found, or confirmation that one was kept.",
  },
  "object-transfer": {
    explain: (from, to) => `${from} sends a file to ${to} or asks to retrieve one.`,
    input: "A file or a reference to one.",
    output: "The requested file, a link to it, or confirmation of the transfer.",
  },
  "model-inference": {
    explain: (from, to) => `${from} asks ${to} to generate an answer or make a prediction.`,
    input: "A question or other input, with any supporting information.",
    output: "An answer or prediction the rest of the system can use.",
  },
  "vector-retrieval": {
    explain: (from, to) => `${from} asks ${to} to find similar items or related information.`,
    input: "A search or an example of what to look for.",
    output: "The closest matches, with references to where they came from.",
  },
  "tool-call": {
    explain: (from, to) => `${from} asks ${to} to complete a specific task.`,
    input: "Instructions and any information the task needs.",
    output: "The result of the task or an explanation of what went wrong.",
  },
  "control-plane": {
    explain: (from, to) => `${from} contacts ${to} to coordinate how the system works.`,
    input: "A setting, instruction, or request for a decision.",
    output: "A decision, a settings change, or confirmation that the instruction was received.",
  },
};

export function describeExchange({ arc, to, purpose, sample }: FlowPreviewStep) {
  if (sample) return { ...sample, purpose: "" };
  if (!arc) return null;
  const { explain, input, output } = exchange[arc.connector.type];
  const { label, type, protocol } = arc.connector;
  // The label describes the drawn direction, so it may be misleading on a reverse pass.
  const caption = !arc.reverse && label !== type && label !== protocol ? label : "";
  if (!arc.reverse && caption && to.responsibilities.length && to.description && !to.description.includes("Source:")) {
    return { explanation: explain(arc.from.name, to.name), purpose: purpose ?? caption, input: caption, output: to.description };
  }
  return { explanation: explain(arc.from.name, to.name), purpose: purpose ?? caption, input, output };
}

/** Each connection is shown once. A reverse arc is available only for two-way connections. */
export function buildFlowPreview(diagram: Pick<Diagram, "nodes" | "connectors">, entryId?: string) {
  const nodes = new Map(diagram.nodes.map((node) => [node.id, node]));
  const incoming = new Set<string>();
  const outgoing = new Map<string, Arc[]>();
  function add(arc: Arc) {
    if (arc.from.id === arc.to.id) return;
    const list = outgoing.get(arc.from.id) ?? [];
    list.push(arc);
    outgoing.set(arc.from.id, list);
  }
  for (const connector of diagram.connectors) {
    const from = nodes.get(connector.source);
    const to = nodes.get(connector.target);
    if (!from || !to || from.id === to.id) continue;
    incoming.add(to.id);
    add({ from, to, connector, reverse: false });
    if (connector.direction === "bidirectional") add({ from: to, to: from, connector, reverse: true });
  }

  const requestedEntry = entryId ? nodes.get(entryId) : undefined;
  const roots = diagram.nodes.filter((node) => !incoming.has(node.id));
  const starts = requestedEntry ? [requestedEntry] : [...roots, ...diagram.nodes.filter((node) => incoming.has(node.id))];
  const steps: FlowPreviewStep[] = [];
  const visited = new Set<string>();
  const seenConnections = new Set<string>();
  for (const start of starts) {
    if (visited.has(start.id)) continue;
    steps.push({ to: start });
    visited.add(start.id);
    const queue = [start];
    for (const node of queue) {
      for (const arc of outgoing.get(node.id) ?? []) {
        if (seenConnections.has(arc.connector.id)) continue;
        seenConnections.add(arc.connector.id);
        const revisit = visited.has(arc.to.id);
        steps.push({ to: arc.to, arc, revisit });
        if (!revisit) {
          visited.add(arc.to.id);
          queue.push(arc.to);
        }
      }
    }
  }

  const outcomes = new Map<string, FlowPreviewStep[]>();
  for (const step of steps) {
    if (outgoing.has(step.to.id)) continue;
    const arrivals = outcomes.get(step.to.id) ?? [];
    arrivals.push(step);
    outcomes.set(step.to.id, arrivals);
  }
  return { steps, outcomes: [...outcomes.values()], covered: visited.size };
}

export function buildFeatureFlowPreview(diagram: Pick<Diagram, "nodes" | "connectors">, feature: StudyFeature) {
  const nodes = new Map(diagram.nodes.map((node) => [node.id, node]));
  const steps: FlowPreviewStep[] = [];
  const covered = new Set<string>();
  for (const [sourceId, targetId, type, purpose] of feature[3]) {
    const from = nodes.get(sourceId);
    const to = nodes.get(targetId);
    const connector = diagram.connectors.find((item) => item.source === sourceId && item.target === targetId && item.type === type);
    if (!from || !to || !connector) continue;
    if (steps.length === 0) steps.push({ to: from });
    covered.add(from.id);
    steps.push({ to, arc: { from, to, connector, reverse: false }, purpose, revisit: covered.has(to.id) });
    covered.add(to.id);
  }
  return { steps, covered: covered.size, complete: steps.length === feature[3].length + 1 };
}
