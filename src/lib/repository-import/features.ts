import { architectureIRFromDiagram } from "@/lib/architecture-ir/snapshot";
import { architectureIRSchema, type ArchitectureIR } from "@/lib/architecture-ir/schema";
import type { Diagram } from "@/lib/domain/schema";
import { repositoryImportId } from "./source";

type Observation = {node: Diagram["nodes"][number]; files: Set<string>; routes:Set<string>};

// Keep the original diagram as the overview. The component graph refines
// each route or dependency using evidence from the same sampled file.
export function repositoryArchitecture(diagram: Diagram, summary: string, roles: Observation[],
  relations: {connector:Diagram["connectors"][number];path:string;inferred:boolean}[],
  routes: Map<string,string[]>) {
  const ir = architectureIRFromDiagram(diagram);
  ir.intent.summary = summary;
  ir.provenance.templateId = repositoryImportId;
  type Graph = NonNullable<ArchitectureIR["componentDesign"]>;
  const parts:Graph["components"] = ir.components.map(c=>({...c,groupId:c.id,id:"part-"+c.id}));
  const edges:Graph["flows"] = ir.flows.map(f=>({...f,source:"part-"+f.source,target:"part-"+f.target}));
  const workflows:NonNullable<Graph["workflows"]> = [];
  const files = new Map<string,string>();
  for (const {node,files:paths} of roles) {
    const parent = parts.find(p=>p.groupId===node.id)!;
    if(node.category !== "compute") continue;
    for (const file of paths) {
      if (parts.length>=100 || !routes.get(file)?.length && !relations.some(r=>r.path===file && r.connector.source===node.id)) continue;
      const id="file-"+parts.length;
      files.set(node.id+"|"+file,id);
      parts.push({...parent,id,name:file.slice(-110),description:"Source file · "+file,
        responsibilities:[(routes.get(file)?.join(", ") || file).slice(0,180)]});
      edges.push({id:"entry-"+id,source:parent.id,target:id,type:"control-plane",label:"Defined in "+file.slice(-90),
        sourcePort:"out",targetPort:"in",direction:"unidirectional",security:{authentication:"",encryption:"",dataClassification:"unspecified"},resilience:{retryPolicy:"",latencyTarget:""}});
      for(const r of relations.filter(r=>r.path===file && r.connector.source===node.id)) {
        const edge=edges.find(e=>e.id===r.connector.id)!;
        edge.source=id;
      }
    }
  }
  for(const {node,files:paths} of [...roles].sort((a,b)=>Number(!!b.routes.size)-Number(!!a.routes.size))) {
    for(const file of paths) {
      const id=files.get(node.id+"|"+file);
      if(!id) continue;
      const start=edges.find(e=>e.target===id)!;
      const targets=edges.filter(e=>e.source===id);
      const names=routes.get(file) ?? [];
      if (!names.length && /(?:package\.json|requirements\.txt|\.csproj)$/.test(file)) continue;
      for(const label of names.length ? names : [file.split("/").pop()!]) {
        if(workflows.length>=20) break;
        const next=/^GET /.test(label) && targets.some(e=>e.label.startsWith("Enqueue ")) ? undefined : targets.find(e=>parts.some(p=>p.id===e.target && p.name.endsWith(" service"))) ??
          targets.find(e=>e.type!=="control-plane") ?? targets[0];
        const sequence=next ? [start,next] : [start];
        if(next?.label.startsWith("Enqueue ")) {
          const consumer=edges.find(e=>e.source===next.target && e.label===next.label.replace("Enqueue ","Dequeue "));
          if(consumer) sequence.push(consumer);
        }
        const last=sequence.at(-1)!;
        const service=edges.find(e=>e.source===last.target && e.id.startsWith("entry-") &&
          edges.some(f=>f.source===e.target && f.type==="database-read-write"));
        if(service){
          const store=edges.find(e=>e.source===service.target && e.type==="database-read-write")!;
          sequence.push(service,store);
        }
        const target=parts.find(p=>p.id===next?.target);
        const title=(node.name+" · "+label).slice(0,120);
        if(workflows.some(w=>w.name===title)) continue;
        workflows.push({name:title,path:[start.source,...sequence.map(e=>e.target)],flowIds:sequence.map(e=>e.id),
          outcome:(file.slice(-135)+(target ? " references "+target.name+". This is file-level evidence only." : " contains the entry point.")).slice(0,320),
          onFailure:"Error handling and runtime effects are unverified. Check the source findings and integration tests."});
      }
    }
  }
  for(const {connector,inferred} of relations) {
    if(workflows.length>=20 || workflows.some(w=>w.flowIds?.includes(connector.id))) continue;
    const edge=edges.find(e=>e.id===connector.id)!;
    const name=(id:string)=>parts.find(p=>p.id===id)!.name;
    workflows.push({name:(name(edge.source)+" → "+name(edge.target)).slice(0,120),
      path:[edge.source,edge.target],flowIds:[edge.id],
      outcome:(inferred?"Inferred dependency · ":"Source reference · ")+edge.label,
      onFailure:"Confirm how this dependency behaves when unavailable. No code was executed."});
  }
  if (!edges.length) return ir;
  ir.componentDesign={components:parts,flows:edges,workflows:workflows.length?workflows:undefined};
  return architectureIRSchema.parse(ir);
}
