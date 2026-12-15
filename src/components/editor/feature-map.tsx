import { useEffect, useRef } from "react";
import { ArrowRight, Boxes, Layers, MousePointer2, Network } from "lucide-react";
import type { FlowPreviewStep } from "@/lib/domain/flow-preview";
import styles from "./feature-map.module.css";

type Walk = {id:string; title:string; steps:FlowPreviewStep[]; flow:{input:string;result:string}};

function readable(text:string) {
  return text.replace(/control[- ]plane[- ]api/gi,"the main request handler")
    .replace(/by digest/gi,"by checking that its contents haven’t changed")
    .replace(/versioned architecture/gi,"saved map of how the code fits together")
    .replace(/pinned repository/gi,"specific version of the code")
    .replace(/verified callback/gi,"confirmed payment message")
    .replace(/authorized GPS stream/gi,"live location they have permission to see")
    .replace(/winning creative or no-bid/gi,"winning ad or a message that no ad won")
    .replace(/reconciliation/gi,"checking that the totals match")
    .replace(/committed\./gi,"saved.")
    .replace(/temporary redirect/gi,"temporary link to the original address")
    .replace(/\bcanary\b/gi,"trial release for a small group")
    .replace(/\bAPI\b/gi,"request handler").replace(/\bCDN\b/g,"nearby delivery servers")
    .replace(/\bdigest-bound\b/g,"version-specific")
    .replace(/\bTTL\b/g,"time limit").replace(/\bP99\b/gi,"99 out of 100 requests");
}

export function actionTitle(title:string) {
  const match=title.match(/^(.+?) API · (GET|POST|PUT|DELETE|PATCH) (.+)$/);
  if(!match) return title;
  const [,area,method,path]=match;
  if(path==="/") return method==="POST" ? "Submit a "+area : "Open the "+area+" page";
  if(path.endsWith("/login")) return "Sign in";
  if(path.endsWith("/follow")) return method==="DELETE"?"Unfollow a profile":"Follow a profile";
  if(path.endsWith("/favorite")) return method==="DELETE"?"Remove from favorites":"Save to favorites";
  const item=path.split("/").filter(p=>p && !p.startsWith(":")).pop()?.replace(/[-_]/g," ") ?? area;
  const verb=method==="POST"?"Create":method==="DELETE"?"Remove":method==="GET"?"View":"Update";
  return verb+" "+(method==="GET" && !path.split("/").at(-1)?.startsWith(":")?item:item.replace(/s$/,""));
}

export function featureNote(w:Walk) {
  const labels=w.steps.map(s=>s.arc?.connector.label ?? "");
  const route=w.title.match(/^(.+?) API · (GET|POST|PUT|DELETE|PATCH) (.+)$/);
  if(route){
    const [,area,method,path]=route;
    if(labels.includes("Enqueue votes")) return "Your vote waits in line until a worker adds it to the tally.";
    if(labels.includes("Read votes")) return "The results page looks up the votes already counted.";
    if(path.endsWith("/login")) return "Sign in so the app knows whose account to open.";
    if(path==="/") return "Open the "+area+" page to get started.";
    if(method==="POST" && path.endsWith("/articles")) return "Send your article to the app so it can save it for readers.";
    return actionTitle(w.title)+". Follow the highlighted parts to see where the request goes.";
  }
  if(labels.includes("Write votes")) return "This worker saves votes picked up from the waiting line.";
  if(w.flow.result.includes("file-level evidence") || w.flow.result.includes("entry point")) return "Follow the files that may handle this task. The running app may take a different path.";
  return readable(w.flow.input===w.title ? w.flow.result : w.flow.input);
}

export function explainStep(step:FlowPreviewStep, label:string, from:string, to:string) {
  if(step.sample) return readable(step.sample.explanation);
  if(label.startsWith("Defined in ")) return "This is where the instructions for this part live. The file is a place to look in the code, not another server.";
  if(label.startsWith("Enqueue ")) return "The app puts "+label.slice(8)+" in a waiting line so people can keep using the app while the work finishes.";
  if(label.startsWith("Dequeue ")) return "The worker picks up the next item in the waiting line so it can be processed.";
  if(label==="Source import") return "The code here uses instructions from "+readable(to)+". The files alone cannot tell us when those instructions run.";
  if(label==="Declared dependency") return "The project lists "+to+" as a tool it uses. We haven’t seen when it is used.";
  if(/^Read /i.test(label)) return readable(from)+" looks up "+readable(label.slice(5))+" in "+to+".";
  if(/^Write /i.test(label)) return readable(from)+" saves "+readable(label.slice(6))+" in "+to+" for later.";
  if(/lookup|query/i.test(label)) return readable(from)+" asks "+readable(to)+" to find a saved answer for this request.";
  if(/invalidat/i.test(label)) return readable(to)+" is told to stop using an old copy so the next visitor gets up-to-date information.";
  if(/enqueue|async-message|pub-sub/.test(step.arc?.connector.type ?? "")) return readable(from)+" leaves a message for "+readable(to)+" to handle separately. It can carry on without waiting for a reply.";
  if(/database-read-write/.test(step.arc?.connector.type ?? "")) return readable(from)+" uses "+readable(to)+" to look up or save information for this step.";
  if(from===to) return "The work stays inside "+readable(to)+". Open Component design to see which parts are involved.";
  return readable(from)+" sends "+(label ? readable(label).replace(/^[A-Z][a-z]/,s=>s.toLowerCase()) : "the request")+" to "+readable(to)+".";
}

export function featureGroups(walks:Walk[]) {
  const users = new Map<string,Walk[]>();
  const groups = walks.map(w=>{
    const items = new Map<string,{name:string;step:number}>();
    w.steps.forEach((s,i)=>{
      for(const n of [s.arc?.from,s.to]) {
        if(!n || items.has(n.id)) continue;
        items.set(n.id,{name:n.name,step:i});
        users.set(n.id,[...(users.get(n.id) ?? []),w]);
      }
    });
    return {walk:w,items:[...items]};
  });
  return {groups,users};
}

export function FeatureMap({model,selected,index,components,choose}:{
  model:ReturnType<typeof featureGroups>;selected:string;index:number;components:boolean;
  choose:(id:string,index:number)=>void;
}) {
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const el=root.current?.querySelector<HTMLElement>('[data-selected="true"]');
    if(!el) return;
    const target = el.offsetHeight > (root.current?.clientHeight ?? 0) ? el.querySelector('[data-to="true"]') ?? el : el;
    target.scrollIntoView({block:"nearest",inline:"nearest"});
  },[selected,index]);
  const focus=model.groups.find(g=>g.walk.id===selected)?.walk.steps[index];
  return <div ref={root} className={styles.map} aria-label="Feature map" role="region">
    <header><h2>{components?<Boxes size={20}/>:<Network size={20}/>}{components?"Components":"Systems"} by feature</h2>
      <p>Choose a feature or a part to follow its steps. Shared parts appear in more than one feature.</p>
    </header>
    {model.groups.map(({walk,items},i)=>{
      const active=walk.id===selected;
      const current=active ? walk.steps[index] : undefined;
      return <section key={walk.id} data-selected={active} aria-label={walk.title}>
        <div className={styles.heading}>
          <button onClick={()=>choose(walk.id,0)} aria-pressed={active}><span>{String(i+1).padStart(2,"0")}</span>{actionTitle(walk.title)}</button>
          <div className={styles.note}>{featureNote(walk)}</div>
        </div>
        <div className={styles.parts}>
          {items.map(([id,item],j)=>{
            const used=model.users.get(id)!;
            const to=current?.to.id===id;
            const from=(current?.arc?.from.id ?? current?.to.id)===id;
            return <div key={id} className={styles.part}>
              {j>0 && walk.steps.some(s=>s.arc?.from.id===items[j-1][0] && s.to.id===id) && <ArrowRight size={14} aria-hidden/>}
              <button data-related={!active && (focus?.to.id===id || focus?.arc?.from.id===id)} data-to={to} data-from={from} title={used.map(w=>w.title).join(" · ")} onClick={()=>choose(walk.id,item.step)}>
                {from && <span className={styles.sender}><MousePointer2 size={14} fill="currentColor"/>Senior Architect</span>}
                <b>{item.name}</b>
                <small data-shared={used.length>1}>{used.length>1?<><Layers size={12}/>Shared · {used.length} features</>:"Only here"}</small>
                {to && <span className={styles.receiver}><MousePointer2 size={14} fill="currentColor"/>Software Engineer</span>}
              </button>
            </div>;
          })}
        </div>
      </section>;
    })}
  </div>;
}
