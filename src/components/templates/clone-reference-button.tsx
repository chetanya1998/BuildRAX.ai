"use client";

import { CopyPlus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { loadProjectDestinations } from "@/components/editor/project-destinations";
import { Button, ButtonLink } from "@/components/ui/button";
import styles from "./clone-reference.module.css";

export function CloneReferenceButton({ referenceId }: { referenceId: string }) {
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<Awaited<ReturnType<typeof loadProjectDestinations>>>();
  useEffect(() => {
    if (!open) return;
    let active = true;
    void loadProjectDestinations().then((items) => { if (active) setResults(items); });
    return () => { active = false; };
  }, [open]);
  const query = `?clone=${encodeURIComponent(referenceId)}` as const;
  return <div className={styles.wrapper}>
    <Button variant="secondary" type="button" aria-expanded={open} onClick={() => setOpen(!open)}><CopyPlus size={15} aria-hidden="true" />Clone to project</Button>
    {open && <div className={styles.picker} aria-label="Choose a project" role="region">
      <strong>Choose a project</strong>
      {!results ? <p role="status">Loading projects…</p> : <div>
        {results.projects.length > 0 && <><span>Workspace projects</span>{results.projects.map(({ id, name }) => <Link key={id} href={`/projects/${id}/canvas${query}`}>{name}</Link>)}</>}
        {results.drafts.length > 0 && <><span>Browser drafts</span>{results.drafts.map(({ id, name }) => <Link key={id} href={`/draft/${id}${query}`}>{name}</Link>)}</>}
        {!results.projects.length && !results.drafts.length && <p>Open an editable copy first, or sign in to choose a saved project.</p>}
        {results.guest && <ButtonLink href="/sign-in" variant="tertiary">Sign in</ButtonLink>}
      </div>}
    </div>}
  </div>;
}
