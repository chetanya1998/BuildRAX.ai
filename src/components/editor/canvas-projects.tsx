import { useEffect, useState } from "react";
import { FolderKanban, X } from "lucide-react";
import { loadProjectDestinations, type ProjectOption } from "./project-destinations";
import styles from "./editor.module.css";

export function CanvasProjects({ diagramId, projectId, knownProjects, onClose, onOpen }: {
  diagramId: string;
  projectId?: string;
  knownProjects?: ProjectOption[];
  onClose: () => void;
  onOpen: (id: string, local: boolean) => void;
}) {
  const [projects, setProjects] = useState<Awaited<ReturnType<typeof loadProjectDestinations>>>();
  useEffect(() => {
    let active = true;
    void loadProjectDestinations(knownProjects).then((items) => { if (active) setProjects(items); });
    return () => { active = false; };
  }, [knownProjects]);
  return <aside className={styles.projectDrawer} aria-label="Canvas projects">
    <header className={styles.panelHead}><strong><FolderKanban size={16} /> Projects</strong><button className={styles.close} type="button" aria-label="Collapse projects" onClick={onClose}><X size={16} /></button></header>
    <div className={styles.projectList}>
      {!projects && <p role="status">Loading projects…</p>}
      {projects?.projects.length ? <><h3>Workspace projects</h3>{projects.projects.map(({ id, name }) => <button type="button" key={id} aria-current={id === projectId ? "page" : undefined} onClick={() => onOpen(id, false)}>{name}</button>)}</> : null}
      {projects?.drafts.length ? <><h3>Browser drafts</h3>{projects.drafts.map(({ id, name }) => <button type="button" key={id} aria-current={id === diagramId ? "page" : undefined} onClick={() => onOpen(id, true)}>{name}</button>)}</> : null}
      <a href="/dashboard">Open projects dashboard</a>
    </div>
  </aside>;
}
