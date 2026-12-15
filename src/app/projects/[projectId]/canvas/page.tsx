import { ArchitectureEditor } from "@/components/editor/architecture-editor";
import { listPersistedProjects, loadProjectArchitecture } from "@/lib/supabase/projects";
import { notFound } from "next/navigation";
import { referenceForProject } from "@/lib/reference-design/library";

export default async function ProjectCanvasPage({ params, searchParams }: { params: Promise<{ projectId: string }>; searchParams: Promise<{ clone?: string; view?: string }> }) {
  const { projectId } = await params;
  const [architecture, projects, { clone, view }] = await Promise.all([loadProjectArchitecture(projectId), listPersistedProjects(true), searchParams]);
  if (!architecture) notFound();
  return <ArchitectureEditor componentFirst={view === "components"} initialDiagram={architecture.diagram} initialIR={architecture.ir} initialTraceability={architecture.traceability} initialIrVersion={architecture.irVersion} initialDocument={architecture.document} initialDocumentVersion={architecture.documentVersion} initialDocumentSource={architecture.documentSource} recoveryScope={architecture.recoveryScope} persisted projectId={projectId} projectOptions={projects.map(({ id, name }) => ({ id, name }))} pendingReference={typeof clone === "string" && projects.some(({ id }) => id === projectId) ? referenceForProject(clone) : undefined} />;
}
