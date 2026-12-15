import type { ArchitectureIR } from "@/lib/architecture-ir/schema";
import type { FlowPreviewStep } from "./flow-preview";
import type { Diagram } from "./schema";

// A system boundary collapses internal hops. Keep the exact edge ID when
// multiple messages travel between the same two systems.
export function workflowWalks(
  diagram: Pick<Diagram,"nodes"|"connectors">,
  graph: NonNullable<ArchitectureIR["componentDesign"]>,
  components: boolean,
) {
  const nodes = new Map(diagram.nodes.map(n=>[n.id,n]));
  const parents = new Map(graph.components.map(c=>[c.id,c.groupId]));
  const node = (id:string) => nodes.get(components ? id : parents.get(id) ?? "");
  return (graph.workflows ?? []).map((w,index)=>{
    const steps: FlowPreviewStep[] = [];
    const visited = new Set<string>();
    let complete = true;
    for (const [i,src] of w.path.slice(0,-1).entries()) {
      const dst = w.path[i+1];
      const from = node(src), to = node(dst);
      if (!from || !to) { complete=false; break; }
      visited.add(from.id);
      visited.add(to.id);

      const id = w.flowIds?.[i] ?? graph.flows.find(f=>f.source===src && f.target===dst)?.id;
      if (from.id === to.id) {
        steps.push({to, workflowEdge:id});
        continue;
      }
      const connector = diagram.connectors.find(e=>e.id===id && e.source===from.id && e.target===to.id);
      if (!connector) { complete=false; break; }
      steps.push({to,workflowEdge:id,arc:{from,to,connector,reverse:false}});
    }
    const first = node(w.path[0]);
    if (first && !steps.length) steps.push({to:first});
    return {id:"workflow-"+index,title:w.name,steps,covered:visited.size,complete,
      flow:{input:w.name,result:w.outcome,onFailure:w.onFailure}};
  });
}
