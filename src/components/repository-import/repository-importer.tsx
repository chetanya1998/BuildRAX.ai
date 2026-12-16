"use client";

import { actionTitle } from "@/lib/repository-import/action-title";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, FolderOpen, GitBranch, Network, ArrowRight, FileText, FolderTree } from "lucide-react";
import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { Button } from "@/components/ui/button";
import type { analyzeRepository } from "@/lib/repository-import/analyze";
import { maxRepositoryPaths, parseRepositoryLocation, readRepositorySample, repositoryPathAllowed } from "@/lib/repository-import/source";
import styles from "./repository-import.module.css";

type ImportResult = ReturnType<typeof analyzeRepository>;
const folderAttribute = { webkitdirectory: "" } as InputHTMLAttributes<HTMLInputElement>;

export function RepositoryImporter() {
  const router = useRouter();
  const [mode, setMode] = useState<"url" | "folder">("url");
  const [url, setUrl] = useState("");
  const [revision, setRevision] = useState("");
  const [folder, setFolder] = useState<FileList | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [report, setReport] = useState<ImportResult>();
  const active = useRef<AbortController>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function localImport(files: FileList, signal: AbortSignal): Promise<ImportResult> {
    const name = files[0].webkitRelativePath.split("/")[0] || "Source folder";
    const fileByPath = new Map<string, File>();
    let partial = false;
    for (const file of files) {
      const path = file.webkitRelativePath.split("/").slice(1).join("/");
      if (!repositoryPathAllowed(path)) continue;
      if (fileByPath.size >= maxRepositoryPaths) { partial = true; break; }
      fileByPath.set(path, file);
    }
    const entries = [...fileByPath].map(([path, file]) => ({ path, size: file.size }));
    const sample = await readRepositorySample(entries, (path) => fileByPath.get(path)!.text(), signal);
    if (signal.aborted) throw signal.reason;
    if (!sample.files.length) throw new Error("This folder has no readable source files. Choose the repository’s source folder.");
    const { analyzeRepository } = await import("@/lib/repository-import/analyze");
    return analyzeRepository({ name, entries, files: sample.files, partial: partial || sample.partial });
  }

  function reset() {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setError("");
    setStatus("");
    setReport(undefined);
  }

  async function analyze(address = url) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    setStatus(mode === "url" ? "Reading repository files…" : "Reading source files in your browser…");
    try {
      let result: ImportResult;
      if (mode === "url") {
        parseRepositoryLocation(address, revision);
        const requestImport = () => fetch("/api/v1/repository-imports", {
          method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url: address, revision }), signal: controller.signal,
        });
        let response = await requestImport();
        if (response.status === 401) {
          const guest = await fetch("/api/v1/guest-session", { method: "POST", signal: controller.signal });
          if (!guest.ok) throw new Error("A guest session couldn’t be opened. Try again or choose a local folder.");
          response = await requestImport();
        }
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "The repository could not be imported.");
        result = body;
      } else {
        if (!folder?.length) throw new Error("Choose a source folder to import.");
        result = await localImport(folder, controller.signal);
      }
      if (controller.signal.aborted) return;
      setReport(result);
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "Couldn’t read the repository.");
    } finally {
      if (active.current === controller) resetProgress();
    }
  }

  function resetProgress() {
    active.current = null;
    setBusy(false);
    setStatus("");
  }

  async function generate(result: ImportResult) {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    try {
      setStatus(`Opening ${result.diagram.nodes.length} components on the canvas…`);
      const [{ presentationFromDiagram }, { saveDraft }] = await Promise.all([
        import("@/lib/architecture-ir/snapshot"), import("@/lib/storage/drafts"),
      ]);
      if (controller.signal.aborted) return;
      const { diagram, document, summary, ir } = result;
      await saveDraft({ id: diagram.id, diagram, document, prompt: summary, status: "ready", createdAt: diagram.createdAt, updatedAt: diagram.updatedAt,
        architecture: { ir, irVersion: 1, presentation: presentationFromDiagram(diagram) } });
      if (controller.signal.aborted) return;
      try { sessionStorage.setItem("buildrax-active-draft", diagram.id); } catch { /* The draft is already saved. */ }
      router.push(`/draft/${diagram.id}`);
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : "The repository could not be imported. Try again.");
    } finally {
      if (active.current === controller) resetProgress();
    }
  }

  return <main id="main" className={styles.page}>
    <Link href="/#design" className={styles.back}><ArrowLeft size={16}/> Design from a prompt</Link>
    <header className={styles.head}>
      <h1>Reverse engineer a repository</h1>
      <p>See what the code does, where each feature lives and how the pieces connect.</p>
    </header>
    <form onSubmit={event => {event.preventDefault(); void analyze();}} className={styles.form} aria-label="Import a repository">
      <div className={styles.row}>
        {mode === "url" ?
          <label className={styles.field}>Repository URL
            <input autoCapitalize="none" type="url" required maxLength={1000} value={url}
              onChange={event => { reset(); setUrl(event.target.value); }}
              onPaste={event => {
                const address = event.clipboardData.getData("text").trim();
                try { parseRepositoryLocation(address,revision); } catch { return; }
                event.preventDefault();
                reset();
                setUrl(address);
                void analyze(address);
              }}
              placeholder="https://github.com/owner/repository" aria-describedby="repository-hosts"/>
          </label> :
          <label className={styles.field}>Source folder<input type="file" {...folderAttribute} onChange={event => {reset(); setFolder(event.target.files);}} /></label>}
        {busy ? <Button type="button" variant="secondary" onClick={reset}>Cancel</Button> :
          <Button className={styles.primary} type="submit" disabled={mode==="url" ? !url.trim() : !folder?.length}>
            <GitBranch size={17}/> {report ? "Analyze again" : "Analyze repository"}
          </Button>}
      </div>
      <p id="repository-hosts" className={styles.hint}>{mode==="url" ? "Paste a public GitHub, GitLab.com or Bitbucket Cloud URL to start automatically." : "Files stay in this browser. The code is never executed."}</p>
      <div className={styles.options}>
        {mode==="url" && <details><summary>Branch or commit</summary>
          <label className={styles.field}>Branch, tag, or commit<input value={revision} onChange={event => {reset(); setRevision(event.target.value);}} maxLength={180} placeholder="Default branch"/></label>
        </details>}
        <button type="button" onClick={()=>{reset();setFolder(null);setMode(mode==="url"?"folder":"url");}}>
          {mode==="url"? <><FolderOpen size={16}/> Choose a local folder</> : <><GitBranch size={16}/> Use a repository URL</>}
        </button>
      </div>
      {error && <p role="alert" className={styles.alert}>{error}</p>}
      {status && <p role="status" className={styles.status}>{status}</p>}
    </form>
    {report ? <Review report={report} busy={busy} generate={()=>void generate(report)}/> :
      <ol className={styles.steps}>
        <li><FileText/> <strong>Read the overview</strong><p>Start with the README and a plain-language summary.</p></li>
        <li><FolderTree/> <strong>Trace the features</strong><p>Check the files and connections behind each finding.</p></li>
        <li><Network/> <strong>Generate the map</strong><p>Explore the big picture and individual parts on the canvas.</p></li>
      </ol>}
  </main>;
}

type Evidence = ImportResult["review"]["files"][number];

function Source({file, label = file.path}:{file:Evidence; label?:string}) {
  return file.url ? <a href={file.url} target="_blank" rel="noopener noreferrer">{label}</a> : <span>{label}</span>;
}

function FileTree({files}:{files:Evidence[]}) {
  let last:string[] = [];
  return <div className={styles.tree}>{files.map(file=>{
    const parts=file.path.split("/");
    const leaf=parts.pop()!;
    let common=0;
    while(common<parts.length && parts[common]===last[common]) common++;
    last=parts;
    return <div key={file.path}>
      {parts.slice(common).map((part,index)=><div key={index} style={{paddingLeft:(common+index)*14}}>{part}/</div>)}
      <div style={{paddingLeft:parts.length*14}}><Source file={file} label={leaf}/></div>
    </div>;
  })}</div>;
}

function Review({report,busy,generate}:{report:ImportResult;busy:boolean;generate:()=>void}) {
  const {readme,files,revision}=report.review;
  const graph=report.ir.componentDesign;
  const workflows=graph?.workflows ?? [];
  const names=report.diagram.nodes.map(node=>node.name);
  const summary = report.diagram.nodes.map(node=>node.semanticType);
  return <section className={styles.report} aria-label="Repository overview">
    <div className={styles.overview}>
      <small>{report.scanned} source files read · {report.paths} eligible paths {revision && "· "+revision.slice(0,8)}</small>
      <h2>{report.diagram.title}</h2>
      {readme?.intro && <blockquote>{readme.intro} <Source file={readme}/></blockquote>}
      <p>The scan found {names.slice(0,5).join(", ")}{names.length>5 && " and "+(names.length-5)+" more parts"}.
        {summary.includes("frontend-app") && " The web interface is where people interact with the app."}
        {summary.includes("backend-service") && " The server code handles requests and applies the app’s rules."}
        {summary.includes("background-worker") && " A background worker handles tasks that can finish later."}
        {summary.some(type=>type.endsWith("database")) && " A database keeps information between visits."}
      </p>
      <p className={styles.hint}>{report.partial && "Only part of this repository was available. "}These connections are inferred from sampled files. No code was run.</p>
      <Button className={styles.primary} disabled={busy} onClick={generate}>Generate architecture <ArrowRight size={16}/></Button>
    </div>
    <div className={styles.columns}>
      <section><h3>Features and connections</h3>
        {workflows.map((workflow,index)=>{
          const path=workflow.path.map(id=>graph?.components.find(part=>part.id===id)?.name);
          const evidence=files.filter(file=>path.includes(file.path) || workflow.path.some(id=>
            graph?.components.find(part=>part.id===id)?.description==="Source file · "+file.path));
          const steps=workflow.flowIds?.flatMap(id=>{
            const edge=graph?.flows.find(flow=>flow.id===id);
            if (!edge || edge.label.startsWith("Defined in ")) return [];
            const target=graph?.components.find(part=>part.id===edge.target)?.name;
            if (edge.label.startsWith("Enqueue ")) return ["The app puts "+edge.label.slice(8)+" in a waiting line."];
            if (edge.label.startsWith("Dequeue ")) return ["A worker takes the next item from the line."];
            if (edge.label.startsWith("Write ")) return ["It saves "+edge.label.slice(6)+" in "+target+"."];
            if (edge.label.startsWith("Read ")) return ["It looks up "+edge.label.slice(5)+" in "+target+"."];
            if (edge.type==="database-read-write") return ["The code can read or save information in "+target+"."];
            if (edge.type==="http-rest") return ["The app asks "+target+" to handle the request."];
            return ["The code refers to "+target+"."];
          });
          return <details key={index} open={index===0}>
            <summary>{actionTitle(workflow.name)}</summary>
            <p>{path.join(" → ")}</p>
            <p>{steps?.length ? steps.join(" ") : workflow.outcome}</p>
            {evidence.map(file=><div key={file.path}><Source file={file}/></div>)}
          </details>;
        })}
        {!workflows.length && <p>No connected feature could be traced. Inspect the individual files below.</p>}
      </section>
      <section><h3>Source guide</h3>
        {readme ? <details open><summary>README outline</summary>
          <Source file={readme}/>
          {readme.headings.map(({depth,title},i)=><div key={i} style={{paddingLeft:(depth-1)*12}}>{title}</div>)}
          {readme.tree && <pre>{readme.tree}</pre>}
          {!readme.headings.length && !readme.tree && <p>No headings or folder tree found.</p>}
        </details> : <p>No readable README.md in the sample.</p>}
        <details open><summary>Sampled file tree</summary><FileTree files={files}/></details>
      </section>
    </div>
  </section>;
}
