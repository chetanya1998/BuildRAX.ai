"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, FolderOpen, GitBranch, Network, Play } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    setStatus(mode === "url" ? "Reading repository files…" : "Reading source files in your browser…");
    try {
      let result: ImportResult;
      if (mode === "url") {
        parseRepositoryLocation(url, revision);
        const requestImport = () => fetch("/api/v1/repository-imports", {
          method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, revision }), signal: controller.signal,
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
      active.current = null;
      setBusy(false);
      setStatus("");
    }
  }

  return <main id="main" className={styles.page}>
    <Link href="/#design" className={styles.back}><ArrowLeft size={16} aria-hidden="true" /> Start building</Link>
    <header className={styles.head}>
      <h1>Reverse engineer a repository</h1>
      <p>Import a repository to see its architecture, inspect the files behind each finding, and trace how data moves through the system.</p>
    </header>
    <div className={styles.workarea}>
      <form onSubmit={submit} className={styles.form} aria-label="Import a repository">
        <fieldset className={styles.sourceChoice} disabled={busy}>
          <legend>Source</legend>
          <label data-selected={mode === "url"}><input type="radio" name="source" checked={mode === "url"} onChange={() => { setMode("url"); setError(""); }} /><GitBranch size={16} aria-hidden="true" /> Repository URL</label>
          <label data-selected={mode === "folder"}><input type="radio" name="source" checked={mode === "folder"} onChange={() => { setMode("folder"); setError(""); }} /><FolderOpen size={16} aria-hidden="true" /> Local folder</label>
        </fieldset>
        {mode === "url" ? <>
          <label className={styles.field}>Repository URL<input autoCapitalize="none" type="url" required maxLength={1000} value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://github.com/owner/repository" aria-describedby="repository-hosts" disabled={busy} /></label>
          <p id="repository-hosts" className={styles.hint}>Public repositories on GitHub, GitLab.com, and Bitbucket Cloud.</p>
          <details className={styles.options}><summary>Choose a branch or commit</summary>
            <label className={styles.field}>Branch, tag, or commit<input value={revision} onChange={(event) => setRevision(event.target.value)} maxLength={180} placeholder="Default branch" disabled={busy} /></label>
          </details>
        </> : <>
          <label className={styles.field}>Source folder<input type="file" {...folderAttribute} onChange={(event) => setFolder(event.target.files)} aria-describedby="local-files" disabled={busy} /></label>
          <p id="local-files" className={styles.hint}>Source files are analyzed in this browser. Pick the folder containing your repository.</p>
        </>}
        {error && <p role="alert" className={styles.alert}>{error}</p>}
        {status && <p role="status" className={styles.status}>{status}</p>}
        <div className={styles.actions}>
          <Button type="submit" disabled={busy || (mode === "url" ? !url.trim() : !folder?.length)}><Network size={16} aria-hidden="true" /> Import architecture</Button>
          {busy && <Button type="button" variant="secondary" onClick={() => active.current?.abort()}>Cancel</Button>}
        </div>
      </form>
      <aside className={styles.result} aria-labelledby="import-output">
        <h2 id="import-output">What opens on the canvas</h2>
        <ol>
          <li><GitBranch size={18} aria-hidden="true" /><div><strong>Source findings</strong><p>Inspect sampled files, entry points, and API routes.</p></div></li>
          <li><Network size={18} aria-hidden="true" /><div><strong>High-level and component views</strong><p>Follow source references and review inferred dependencies.</p></div></li>
          <li><Play size={18} aria-hidden="true" /><div><strong>Feature viewer</strong><p>Select an inferred feature to trace its routes, files and dependencies. The importer samples source without executing it.</p></div></li>
        </ol>
      </aside>
    </div>
  </main>;
}
