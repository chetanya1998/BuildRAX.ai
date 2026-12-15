import { readFile } from "node:fs/promises";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArchitectureEditor } from "@/components/editor/architecture-editor";
import { LandingHeader } from "@/components/landing/landing-header";
import { localGuestEnabled } from "@/lib/ai/local-guest";
import { architectureIRSchema } from "@/lib/architecture-ir/schema";
import { validateArchitectureIR } from "@/lib/architecture-ir/validator";
import { compileArchitectureIR } from "@/lib/architecture-ir/compiler";
import { diagramSchema } from "@/lib/domain/schema";
import styles from "./review.module.css";

const samples = ["shortener", "delivery", "streaming", "exchange", "factory"];

type Version = "review" | "original" | "revised";

async function readSample(slug: string, version: Version) {
  if (!samples.includes(slug)) return null;
  try {
    const file = await readFile(process.cwd() + "/.local-designs/" + (version === "original" ? "" : version + "/") + slug + ".json", "utf8");
    const { ir, model } = JSON.parse(file);
    const parsed = architectureIRSchema.parse(ir);
    if (!parsed.componentDesign || !validateArchitectureIR(parsed).valid) return null;
    return { slug, ir: parsed, graph: parsed.componentDesign, model: String(model), version };
  } catch { return null; }
}

function Views({data}: {data: NonNullable<Awaited<ReturnType<typeof readSample>>>}) {
  const {ir,slug,graph,model,version} = data;
  const query = {sample:slug, version};
  const parts = new Map(graph.components.map(p=>[p.id,p.name]));
  return <section>
    <small>{version === "review" ? "Engineering revision · manually edited" : (version === "revised" ? "AI rerun" : "Original AI draft") + " · " + model} · {graph.flows.length} component connections</small>
    <div>
      <Link href={{ pathname: "/local-designs", query }}>High-level design · {ir.components.length} systems</Link>
      <Link href={{ pathname: "/local-designs", query: { ...query, view: "components" } }}>Components · {graph.components.length} nodes</Link>
    </div>
    {graph.workflows && <details><summary>{graph.workflows.length} workflows and failure responses</summary>
      {graph.workflows.map((w,i)=><section key={i}>
        <strong>{w.name}</strong>
        <p>{w.path.map(id=>parts.get(id)).join(" → ")}</p>
        <p><b>Result</b> · {w.outcome}</p>
        <p><b>On failure</b> · {w.onFailure}</p>
      </section>)}
    </details>}
    <details><summary>Design decisions and assumptions</summary>{ir.decisions.map(d=><p key={d.id}><strong>{d.title}</strong> — {d.rationale}</p>)}</details>
  </section>;
}

export default async function Review({searchParams}: {searchParams: Promise<{sample?:string;feature?:string;view?:string;preview?:string;version?:string}>}) {
  if (!localGuestEnabled((await headers()).get("host"))) notFound();
  const {sample,view,preview,version,feature} = await searchParams;
  if (sample === "voting" || sample === "realworld") {
    const raw = await readFile(process.cwd()+"/.local-designs/repositories/"+sample+".json","utf8").catch(()=>null);
    if (!raw) notFound();
    const {ir,diagram,document}=JSON.parse(raw);
    const parsed = architectureIRSchema.parse(ir);
    const index = Number(feature);
    const selected = preview==="features" && Number.isInteger(index) && parsed.componentDesign?.workflows?.[index];
    return <ArchitectureEditor key={[sample,view,preview,feature].join("-")} initialIR={parsed}
      resumeWalk={selected ? {walk:"workflow-"+index,index:0,playing:false} : undefined}
      initialDiagram={diagramSchema.parse(diagram)} initialDocument={document} componentFirst={view==="components"}
      startFeatures={preview==="features"} startPreview={preview==="features" || preview==="1"} readOnly/>;
  }
  if (sample) {
    const data = await readSample(sample, version === "revised" || version === "review" ? version : "original");
    if (!data) notFound();
    return <ArchitectureEditor key={[sample,version,view,preview].join("-")} initialDiagram={compileArchitectureIR(data.ir)} initialIR={data.ir}
      componentFirst={view === "components"} startFeatures={preview==="features"} startPreview={preview === "1" || preview==="features"} readOnly />;
  }
  const results = await Promise.all(samples.map(slug=>Promise.all([readSample(slug,"original"),readSample(slug,"revised"),readSample(slug,"review")])));
  return <><LandingHeader /><main className={styles.review}>
    <p>LOCAL PREVIEW / OPENROUTER</p>
    <h1>Architecture walkthroughs</h1>
    <p>Compare the original AI drafts with the engineering revisions. New AI runs appear separately when they pass validation. Open a canvas and select Play preview to trace the connections. The workflow lists verify paths through the graph. Performance and costs are estimates.</p>
    {results.map(([original,revised,review]) => {
      const data = review ?? revised ?? original;
      if (!data) return null;
      return <article key={data.slug} id={data.slug}>
        <h2>{data.ir.intent.title}</h2><p>{data.ir.intent.summary}</p>
        {review && <Views data={review}/>}
        {revised && <Views data={revised}/>}
        {original && <Views data={original}/>}
      </article>;
    })}
  </main></>;
}
