"use client";

import { actionTitle, FeatureMap, explainStep, featureGroups, featureNote } from "./feature-map";
import { useHydrated } from "@/lib/ui/use-hydrated";
import { MousePointer2, ChevronLeft, ChevronRight, GripHorizontal, Maximize, PanelRightClose, PanelRightOpen, Pause, Play, RotateCcw, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { caseStudies } from "@/lib/case-studies/catalog";
import { buildCaseStudyTemplate } from "@/lib/case-studies/model";
import { captureProductEvent } from "@/lib/analytics/product";
import { buildFeatureFlowPreview, buildFlowPreview, describeExchange, type FlowPreviewStep } from "@/lib/domain/flow-preview";
import type { Diagram } from "@/lib/domain/schema";
import { componentEvidence, expandComponentPreview, referenceOrigin, referenceView } from "@/lib/reference-design/architecture";
import { canvasPatternWalks } from "@/lib/system-design/canvas-patterns";
import { PlaybackSpeed } from "@/components/ui/playback-speed";
import styles from "./editor.module.css";

import { workflowWalks } from "@/lib/domain/workflow-walks";
import type { ArchitectureIR } from "@/lib/architecture-ir/schema";

type CursorState = {walk:string;edge?:string;index:number;playing:boolean};
type Props = {
  highLevelNodes?: Diagram["nodes"];
  featureMode?:boolean;
  initialWalk?:CursorState;
  rememberWalk?:(value:CursorState)=>void;
  workflowGraph?: ArchitectureIR["componentDesign"];
  showComponents?: boolean;
  diagram: Diagram;
  summary?: string;
  templateId?: string;
  floating: boolean;
  wholeDiagram: boolean;
  onToggleDock: () => void;
  onToggleFraming: () => void;
  onStep: (step: FlowPreviewStep | null) => void;
  speed: number;
  onSpeed: (value: number) => void;
  onPlaying: (value: boolean) => void;
  onClose: () => void;
};

function featureLabel(title:string) {
  const plain=actionTitle(title);
  return plain===title ? title : plain+" · "+title;
}

const stepTitle = (step: FlowPreviewStep) => step.arc
  ? step.arc.from.name + " → " + step.to.name
  : (step.workflowEdge ? "Inside " : "Start at ") + step.to.name;

export function FlowPreviewPanel({ highLevelNodes, featureMode, initialWalk, rememberWalk, workflowGraph, showComponents, diagram, summary, templateId, floating, wholeDiagram, onToggleDock, onToggleFraming, onStep, onClose, speed, onSpeed, onPlaying }: Props) {
  const hydrated = useHydrated();
  const [origin, caseId, originalFeature] = referenceOrigin(templateId).split("/");
  const componentView = referenceView(templateId) === "components";
  const [featureId, setFeatureId] = useState(originalFeature ?? (featureMode && origin==="case-study" ? "0" : ""));
  const [authoredId, setAuthoredId] = useState(initialWalk?.walk ?? (featureMode && origin==="case-study" ? "case-"+(originalFeature ?? "0") : featureMode && workflowGraph?.workflows ? "workflow-0" : origin === "system-design" ? "0" : ""));
  const [entry, setEntry] = useState("");

  const [playing, setPlaying] = useState(() => initialWalk?.playing ?? (!featureMode && origin !== "system-design" && typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches));
  const [position, setPosition] = useState<{ x: number; y: number }>();
  const panel = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number }>(null);
  const { nodes, connectors } = diagram;
  const entireTrace = useMemo(() => buildFlowPreview({ nodes, connectors }, entry || undefined), [nodes, connectors, entry]);
  const patternWalks = useMemo(() => {
    if(featureMode && origin==="case-study"){
      const study=caseStudies.find(c=>c.id===caseId);
      if(study) return study.features.flatMap((item,i)=>{
        if(originalFeature!==undefined && i!==Number(originalFeature)) return [];
        const base=componentView ? buildCaseStudyTemplate(study,study.features[Number(originalFeature)]).diagram : {nodes,connectors};
        const trace=buildFeatureFlowPreview(base,item);
        const view=componentView ? expandComponentPreview({nodes,connectors},trace.steps) : trace;
        return [{...view,complete:view.complete && trace.complete,id:"case-"+i,title:item[0],flow:{input:item[1],result:item[2]}}];
      });
    }
    return workflowGraph?.workflows
    ? workflowWalks({nodes, connectors}, workflowGraph, Boolean(showComponents))
    : canvasPatternWalks({ nodes, connectors }, templateId);
  }, [nodes, connectors, templateId, workflowGraph, showComponents,featureMode,origin,caseId,componentView,originalFeature]);
  const model=useMemo(()=>featureGroups(patternWalks),[patternWalks]);
  const authored = patternWalks.find(({ id }) => id === authoredId);
  const { study, feature, featuredTrace } = useMemo(() => {
    const study = origin === "case-study" ? caseStudies.find(({ id }) => id === caseId) : undefined;
    const feature = featureId === "" ? undefined : study?.features[Number(featureId)];
    if (!study || !feature) return { study, feature };
    if (!componentView) return { study, feature, featuredTrace: buildFeatureFlowPreview({ nodes, connectors }, feature) };
    const canonical = buildCaseStudyTemplate(study, study.features[Number(originalFeature)]).diagram;
    const original = buildFeatureFlowPreview(canonical, feature);
    const expanded = expandComponentPreview({ nodes, connectors }, original.steps);
    return { study, feature, featuredTrace: { ...expanded, complete: original.complete && expanded.complete } };
  }, [origin, caseId, originalFeature, featureId, componentView, nodes, connectors]);
  const { steps, covered } = authored ?? (featuredTrace?.steps.length ? featuredTrace : entireTrace);
  const [index,setIndex] = useState(()=>{
    if(!initialWalk) return featureMode ? 0 : -1;
    const match = initialWalk.edge ? steps.findIndex(s=>(s.workflowEdge ?? s.arc?.connector.id)===initialWalk.edge) : -1;
    return match>=0 ? match : Math.min(initialWalk.index,steps.length);
  });
  const overview = index === -1;
  const finished = index >= steps.length;
  const step = steps[index];
  const movement = step ? describeExchange(step) : null;
  const connector = step?.arc?.connector;
  const activeEdge = step?.workflowEdge ?? connector?.id;
  const detail = activeEdge ? workflowGraph?.flows.find(f=>f.id===activeEdge) : undefined;
  const matched = authored ?? (activeEdge ? patternWalks.find(w=>w.steps.some(s=>(s.workflowEdge ?? s.arc?.connector.id)===activeEdge)) : undefined);
  const matchedIndex = matched===authored ? index : matched?.steps.findIndex(s=>(s.workflowEdge ?? s.arc?.connector.id)===activeEdge) ?? -1;
  const fromPart = workflowGraph?.components.find(p=>p.id===detail?.source);
  const toPart = workflowGraph?.components.find(p=>p.id===detail?.target);
  const systems = [...new Set([fromPart?.groupId, toPart?.groupId])]
    .map(id=>highLevelNodes?.find(n=>n.id===id)?.name).filter(Boolean);
  const next = steps[index + 1];
  useEffect(()=>{rememberWalk?.({walk:authoredId,index,edge:activeEdge,playing});},[rememberWalk,authoredId,index,activeEdge,playing]);
  const purpose = movement?.purpose || (step && (componentEvidence(step.to)?.explanation ?? step.to.responsibilities[0]));
  const introduction = detail && !connector ? "Inside "+step?.to.name+", "+fromPart?.name+" sends "+detail.label+" to "+toPart?.name+"." : movement?.explanation ?? (index === 0 ? feature?.[1] : undefined) ?? (next?.arc
    ? "The walkthrough starts here. The next step shows where information goes first."
    : "This part has no connection to follow from here.");
  const nextHandoff = next?.arc
    ? next.arc.from.id === step?.to.id
      ? next.arc.from.name + " passes information to " + next.to.name + "."
      : "Next, follow the connection from " + next.arc.from.name + " to " + next.to.name + "."
    : next && "A separate path starts at " + next.to.name + ".";
  const description = authored?.flow.input ?? feature?.[1] ?? study?.summary ?? summary ?? "Follow the information through this diagram to see how its parts work together.";
  const duration = Math.max(overview ? 9000 : 6500, (overview ? description
    : [introduction, purpose, movement?.input, movement?.output, nextHandoff].filter(Boolean).join(" ")
  ).split(/\s+/).length * 280);

  useEffect(() => { onStep(step ?? null); }, [onStep, step]);
  useEffect(() => { onPlaying(playing && !finished); }, [playing, finished, onPlaying]);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [index, entry, featureId, authoredId]);
  useEffect(() => {
    if (!playing || finished) return;
    const timer = window.setTimeout(() => {
      if (!workflowGraph && authored?.complete && index + 1 === steps.length) captureProductEvent("pattern_preview_completed");
      setIndex(index + 1);
    }, duration / speed);
    return () => window.clearTimeout(timer);
  }, [playing, finished, index, step, duration, authored, steps.length, speed, workflowGraph]);
  useEffect(() => {
    const pauseWhenHidden = () => { if (document.hidden) setPlaying(false); };
    document.addEventListener("visibilitychange", pauseWhenHidden);
    return () => document.removeEventListener("visibilitychange", pauseWhenHidden);
  }, []);

  const results = (overview || finished) && !feature && !authored ? entireTrace.outcomes.flatMap((arrivals) => {
    const outputs = [...new Set(arrivals.flatMap((arrival) => {
      const result = describeExchange(arrival);
      return result ? [result.output] : [];
    }))];
    return outputs.length ? [{ node: arrivals[0].to, outputs }] : [];
  }) : [];
  const lastHandoff = finished && steps.filter((item) => item.arc).at(-1);
  const lastExchange = lastHandoff ? describeExchange(lastHandoff) : null;

  function seek(nextIndex: number) {
    if (!workflowGraph && authored?.complete && !finished && nextIndex === steps.length) captureProductEvent("pattern_preview_completed");
    setIndex(nextIndex);
    setPlaying(false);
  }

  function chooseFeature(value: string, play = false) {
    setAuthoredId("");
    setFeatureId(value);
    setEntry("");
    setIndex(play ? 0 : -1);
    setPlaying(play);
  }

  function movePanel(x: number, y: number) {
    const workspace = panel.current?.parentElement?.getBoundingClientRect();
    if (workspace) setPosition({ x: x - workspace.left, y: y - workspace.top });
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    const bounds = panel.current?.getBoundingClientRect();
    if (!bounds || event.button !== 0) return;
    drag.current = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  const path=workflowGraph?.workflows?.find((_,i)=>matched?.id==="workflow-"+i)?.path;
  const parts=path?.map(id=>workflowGraph?.components.find(p=>p.id===id));
  const boundaries=parts?.map(p=>highLevelNodes?.find(n=>n.id===p?.groupId)).filter((n,i,a)=>n && n.id!==a[i-1]?.id);
  const mapOpen=featureMode && !!authored;
  const alsoUsedBy=model.users.get(step?.to.id ?? "")?.filter(w=>w.id!==matched?.id) ?? [];
  const simpleStep = step && explainStep(step,detail?.label ?? connector?.label ?? "",fromPart?.name ?? step.arc?.from.name ?? step.to.name,toPart?.name ?? step.to.name);
  function selectWalk(id:string,position:number) {
    setFeatureId("");
    setAuthoredId(id);
    seek(position);
  }
  return <>
    {mapOpen && <div className={styles.mapFrame}>
      <FeatureMap model={model} selected={authored.id} index={index} components={!!showComponents || componentView} choose={selectWalk}/>
    </div>}
    <aside ref={panel} className={styles.flowPreviewPanel} aria-label="Architecture flow preview" data-floating={floating}
    style={position ? { "--floating-x": position.x + "px", "--floating-y": position.y + "px" } as CSSProperties : undefined}>
    <header className={styles.panelHead}>
      <div><strong>{featureMode ? "Feature viewer" : "Flow preview"}</strong><span>Architecture v{diagram.version}</span></div>
      <div className={styles.panelActions}>
        {floating && <button type="button" className={styles.previewDragHandle} aria-label="Move walkthrough panel" title="Drag to move or use arrow keys" onPointerDown={startDrag}
          onPointerMove={(event) => { if (drag.current) movePanel(event.clientX - drag.current.x, event.clientY - drag.current.y); }}
          onLostPointerCapture={() => { drag.current = null; }}
          onKeyDown={(event) => {
            const bounds = panel.current?.getBoundingClientRect();
            if (!bounds || !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
            event.stopPropagation();
            event.preventDefault();
            movePanel(
              bounds.left + (event.key === "ArrowLeft" ? -24 : event.key === "ArrowRight" ? 24 : 0),
              bounds.top + (event.key === "ArrowUp" ? -24 : event.key === "ArrowDown" ? 24 : 0),
            );
          }}><GripHorizontal size={18} /></button>}
        <button type="button" className={styles.close} onClick={onToggleDock} aria-label={floating ? "Dock walkthrough" : "Undock walkthrough"} title={floating ? "Dock walkthrough" : "Undock walkthrough"}>{floating ? <PanelRightClose size={17} /> : <PanelRightOpen size={17} />}</button>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close flow preview" autoFocus><X size={17} /></button>
      </div>
    </header>

    <div className={styles.previewPlayback}>
      <div className={styles.previewTransport} role="group" aria-label="Playback controls">
        <button type="button" onClick={() => seek(index - 1)} disabled={overview} aria-label="Previous step"><ChevronLeft size={16} /></button>
        <button type="button" className={styles.previewPlay} onClick={() => {
          if (finished) { setIndex(-1); setPlaying(true); }
          else if (overview && !playing) { setIndex(0); setPlaying(true); }
          else setPlaying(!playing);
        }}>{finished ? <><RotateCcw size={15} /> Replay</> : playing ? <><Pause size={15} /> Pause</> : <><Play size={15} /> Play</>}</button>
        <button type="button" onClick={() => seek(index + 1)} disabled={finished} aria-label="Next step"><ChevronRight size={16} /></button>
        <PlaybackSpeed speed={speed} onChange={onSpeed} />
        <span role="status">{overview ? "Overview" : finished ? "Preview complete" : "Step " + (index + 1) + " of " + steps.length}</span>
      </div>
      <progress aria-label="Flow preview progress" max={steps.length || 1} value={finished ? steps.length : index + 1} />
      <div className={styles.previewViewActions}>
        <button type="button" onClick={onClose}>Return to canvas</button>
        <button type="button" onClick={() => seek(-1)} aria-pressed={overview}>System overview</button>
        {!mapOpen && <button type="button" onClick={onToggleFraming} disabled={overview || finished} aria-pressed={wholeDiagram || overview || finished}><Maximize size={14} /> {wholeDiagram && !overview && !finished ? "Focus on step" : "Fit whole diagram"}</button>}
      </div>
    </div>

    <div className={styles.flowPreviewBody} ref={body}>
      <section className={styles.featureFocus} aria-label="Feature breakdown">
        <div className={styles.principal} key={activeEdge ?? index}><MousePointer2 size={17} fill="currentColor"/><b>Principal Architect</b></div>
        {patternWalks.length>0 && <label className={styles.featureSelect}>Feature
          <select disabled={!hydrated} aria-label="Workflow" value={authoredId} onChange={e=>selectWalk(e.target.value,e.target.value?0:-1)}>
            <option value="">Entire architecture</option>
            {patternWalks.map(w=><option key={w.id} value={w.id}>{featureLabel(w.title)}</option>)}
          </select>
        </label>}
        {step && <div className={styles.featureNow} aria-live="polite">
          <strong>{matched ? featureLabel(matched.title) : feature?.[0] ?? (detail ? "Supporting connection" : step.to.name)}</strong>
          {matched && <span>Step {matchedIndex+1} of {matched.steps.length}</span>}
          {matched && <p>{featureNote(matched)}</p>}
          {(matched || feature) && simpleStep && <div className={styles.plainStep}>{simpleStep}</div>}

          {matched && !authored && <button onClick={()=>{setAuthoredId(matched.id);seek(matchedIndex);}}>Follow this feature</button>}
          {matched && <div className={styles.featureRail} aria-label="Feature steps">{matched.steps.map((part,i)=>
            <button type="button" key={i} aria-current={i===matchedIndex?"step":undefined}
              aria-label={"Feature step "+(i+1)+" · "+part.to.name} title={part.to.name}
              onClick={()=>{setAuthoredId(matched.id);seek(i);}}>{i+1}</button>)}</div>}
          {!!systems.length && <p>HLD · {systems.join(" → ")}</p>}
          {detail && <p>Components · {fromPart?.name} → {toPart?.name}</p>}
          {parts && <details className={styles.featurePath} onToggle={e=>{if(e.currentTarget.open)setPlaying(false);}}>
            <summary>How the whole feature works</summary>
            <b>Big picture</b>
            <p>{boundaries?.map(n=>n?.name).join(" → ")}</p>
            <b>What each part does</b>
            <ol>{parts.map((p,i)=><li key={i}><b>{p?.name}</b> · {p?.responsibilities[0] ?? p?.description}</li>)}</ol>
          </details>}
        </div>}
      </section>
      {overview && <section className={styles.previewStep} aria-label="System overview">
        <h3>{authored?.title ?? feature?.[0] ?? diagram.title}</h3>
        <p className={styles.previewNarration}>{description}</p>
        <dl>
          <dt>What starts it</dt><dd>{authored ? steps[0]?.arc?.from.name ?? "No matching connections" : steps.filter((item) => !item.arc).map(({ to }) => to.name).join(", ") || "Choose a starting part below."}</dd>
          <dt>What the flow covers</dt><dd>{covered} of {nodes.length} parts and {steps.filter((item) => item.arc).length} connections.</dd>
          {feature && <><dt>What the user gets</dt><dd>{feature[2]}</dd></>}
          {results.length > 0 && <><dt>Where the information ends up</dt><dd>{results.map(({ node }) => node.name).join(", ")}</dd></>}
        </dl>
        {study && !originalFeature && <div className={styles.previewFeatureLinks}>
          <h4>Follow a feature</h4>
          {study.features.map(([name], option) => <button key={name} type="button" onClick={() => chooseFeature(String(option), true)}><Play size={14} />{name}</button>)}
        </div>}
        {patternWalks.length > 0 && <div className={styles.previewFeatureLinks}>
          <h4>{workflowGraph ? "Workflows" : "Pattern walkthroughs"}</h4>
          {patternWalks.map((walk) => <button key={walk.id} type="button" onClick={() => { setAuthoredId(walk.id); setIndex(0); setPlaying(true); }}><Play size={14} />{walk.title}</button>)}
        </div>}
        <details className={styles.previewDetails} onToggle={(event) => { if (event.currentTarget.open) setPlaying(false); }}>
          <summary>Parts in this design</summary>
          <ul>{nodes.map((node) => <li key={node.id}>{node.name}{node.responsibilities[0] ? " · " + node.responsibilities[0] : ""}</li>)}</ul>
        </details>
      </section>}

      {step && <section className={styles.previewStep} aria-label="Current step">
        {!matched && !feature && <>
          <h3>{stepTitle(step)}</h3>
          <p className={styles.previewNarration}>{introduction}</p>
          {purpose && purpose!==movement?.input && <p>{purpose}</p>}
          {movement && <dl><dt>What moves</dt><dd>{movement.input}</dd><dt>What comes out</dt><dd>{movement.output}</dd></dl>}
        </>}
        {feature && <h3>{step.purpose ?? feature[0]}</h3>}
        {step.sample && <p>{step.sample.output}</p>}
        <div className={styles.stepFocus} key={activeEdge ?? index}>
          <div><strong>Starts here · {step.arc?.from.name ?? step.to.name}</strong>
            <p>{step.arc ? "This part passes the work along." : "This part handles the work internally."}</p></div>
          <div><strong>{step.to.name}</strong>
            {matched && <p>{alsoUsedBy.length ? "Also used by "+alsoUsedBy.map(w=>actionTitle(w.title)).join(", ")+".":"Only this feature uses it in the mapped paths."}</p>}
          </div>
        </div>
        {nextHandoff && <p className={styles.previewNarration}>{nextHandoff}</p>}
        {(matched || feature) && <details className={styles.previewDetails}><summary>How this step works</summary>
          <p>{introduction}</p>
          {purpose && purpose!==step.purpose && <p>{purpose}</p>}
          {movement && <p>{movement.input} {movement.output}</p>}
        </details>}
        {step.revisit && <p>This connection leads to a part already shown.</p>}
        {(connector || step.to.description) && <details key={"technical-"+index} className={styles.previewDetails} onToggle={(event) => {
          if (event.currentTarget.open) setPlaying(false);
        }}>
          <summary>Technical details</summary>
          {connector && <p>{connector.type}{connector.protocol ? " · " + connector.protocol : ""}{step.arc?.reverse ? " · Reverse direction" : ""}{connector.dataClassification !== "unspecified" ? " · " + connector.dataClassification + " data" : ""}</p>}
          {step.to.description && <p>{step.to.description}</p>}
        </details>}
      </section>}

      {finished && <section className={styles.previewOutcome} aria-label="Walkthrough results" aria-live="polite">
        <h3>{authored || feature ? "What the user gets" : "Where the information ends up"}</h3>
        {authored?.complete ? <><p>{authored.flow.result}</p>{"onFailure" in authored.flow && <p><strong>On failure</strong> · {String(authored.flow.onFailure)}</p>}</> : feature && featuredTrace?.complete ? <p>{feature[2]}</p>
          : results.length > 0 ? <ul>{results.map(({ node, outputs }) => <li key={node.id}>
            <strong>{node.name}</strong>
            {outputs.map((output) => <span key={output}>{output}</span>)}
          </li>)}</ul> : lastHandoff && lastExchange ? <>
            <p>Here’s what the last connection could produce.</p>
            <ul><li><strong>{lastHandoff.to.name}</strong><span>{lastExchange.output}</span></li></ul>
          </> : <p>This path has no connections. Add a connection on the canvas to show where information goes.</p>}
        <p>{covered} of {nodes.length} parts shown.</p>
      </section>}

      {feature && !featuredTrace?.complete && <p className={styles.previewDisclaimer}>Some connections from this case study have changed. The walkthrough uses the connections available on the canvas.</p>}
      {authored && !authored.complete && <p className={styles.previewDisclaimer}>The canvas has changed. Some steps from this pattern no longer match its connections.</p>}
      <p className={styles.previewDisclaimer}>This walkthrough follows the diagram. Results are examples of what the design could produce.</p>
      <div className={styles.previewNavigation}>
        {!authored && (study && originalFeature === undefined
          ? <label className={styles.field}><span>Walkthrough</span><select value={featureId} onChange={(event) => chooseFeature(event.target.value)}>
            <option value="">Entire architecture</option>
            {study.features.map(([name], option) => <option value={option} key={name}>{name}</option>)}
          </select></label>
          : !study && <label className={styles.field}><span>Start from</span><select value={entry} onChange={(event) => { setEntry(event.target.value); seek(-1); }}>
            <option value="">Entire architecture</option>
            {nodes.map((node) => <option key={node.id} value={node.id}>{node.name}</option>)}
          </select></label>)}
        <label className={styles.field}><span>Jump to step</span><select value={index} onChange={(event) => seek(Number(event.target.value))}>
          <option value={-1}>System overview</option>
          {steps.map((item, i) => <option key={i} value={i}>{i + 1}. {stepTitle(item)}</option>)}
          <option value={steps.length}>Walkthrough results</option>
        </select></label>
      </div>
      <details className={styles.previewDetails} onToggle={(event) => { if (event.currentTarget.open) setPlaying(false); }}>
        <summary>Read all steps</summary>
        <ol className={styles.previewStepList}>{steps.map((item, i) => {
          const details = describeExchange(item);
          return <li key={i}>
            <button type="button" aria-current={index === i ? "step" : undefined} onClick={() => seek(i)}>{stepTitle(item)}</button>
            {details && <p>{details.purpose || details.explanation} {details.output}</p>}
          </li>;
        })}</ol>
      </details>
    </div>
  </aside></>;
}
