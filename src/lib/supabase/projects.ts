import "server-only";

import { diagramSchema, type Diagram } from "@/lib/domain/schema";
import { architecturePresentationSchema, type ArchitecturePresentation } from "@/lib/architecture-ir/snapshot";
import { migrateArchitectureIR, type ArchitectureIR } from "@/lib/architecture-ir/schema";
import { createSupabaseServerClient } from "./server";
import { readArchitectureVersion } from "./architecture-artifacts";
import type { TraceabilityBundle } from "@/lib/intelligence/schema";

export type PersistedProjectSummary = {
  id: string;
  name: string;
  description: string;
  updatedAt: string;
  diagramCount: number;
};

type DiagramRow = {
  id: string;
  title: string;
  current_version: number;
  created_at: string;
  updated_at: string;
  project_id: string;
};

export type PersistedArchitecture = {
  diagram: Diagram;
  ir: ArchitectureIR;
  presentation: ArchitecturePresentation;
  irVersion: number;
  traceability?: TraceabilityBundle;
  document: string;
  documentVersion: number;
  documentSource: "user-edit" | "ai-generated" | "guest-migration" | "legacy";
  recoveryScope: { kind: "account"; userId: string; workspaceId: string };
};

function normalizeDiagram(payload: unknown, row: DiagramRow): Diagram {
  const candidate = {
    ...(payload as Record<string, unknown>),
    id: row.id,
    title: row.title,
    version: row.current_version,
    createdAt: (payload as { createdAt?: string }).createdAt ?? row.created_at,
    updatedAt: row.updated_at,
  };
  return diagramSchema.parse(candidate);
}

export async function listPersistedProjects(editableOnly = false): Promise<PersistedProjectSummary[]> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const query = supabase
    .from("projects")
    .select("id, name, description, updated_at, diagrams(id)")
    .is("deleted_at", null)
    .order("updated_at", { ascending: false });
  if (editableOnly) {
    const user = (await supabase.auth.getUser()).data.user;
    if (!user || user.is_anonymous) return [];
    const { data: memberships } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", user.id).in("role", ["owner", "editor"]);
    const workspaces = memberships?.map(({ workspace_id }) => workspace_id) ?? [];
    if (!workspaces.length) return [];
    query.in("workspace_id", workspaces);
  }
  const { data, error } = await query;
  if (error || !data) return [];
  return data.map((project) => ({
    id: project.id,
    name: project.name,
    description: project.description,
    updatedAt: project.updated_at,
    diagramCount: project.diagrams?.length ?? 0,
  }));
}

export async function loadProjectDiagram(projectId: string): Promise<Diagram | null> {
  return (await loadProjectArchitecture(projectId))?.diagram ?? null;
}

export async function loadProjectArchitecture(projectId: string): Promise<PersistedArchitecture | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const [{ data: { user } }, { data: project }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from("projects").select("workspace_id").eq("id", projectId).is("deleted_at", null).maybeSingle(),
  ]);
  if (!user || !project) return null;
  const { data: diagram, error: diagramError } = await supabase
    .from("diagrams")
    .select("id, title, current_version, current_ir_version, created_at, updated_at, project_id")
    .eq("project_id", projectId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (diagramError || !diagram) return null;
  const [snapshotResult, { data: documentRow }] = await Promise.all([
    readArchitectureVersion(supabase, diagram.id, diagram.current_version).catch(() => null),
    supabase.from("documents").select("current_version, document_versions(markdown, version, source)").eq("diagram_id", diagram.id).maybeSingle(),
  ]);
  if (!snapshotResult) return null;

  const normalized = normalizeDiagram(snapshotResult.materializedDiagram, diagram as DiagramRow);
  const documentVersions = documentRow?.document_versions as unknown as Array<{ markdown: string; version: number; source: "user-edit" | "ai-generated" | "guest-migration" | "legacy" }> | undefined;
  const currentDocument = documentVersions?.find((item) => item.version === documentRow?.current_version);
  return {
    diagram: normalized,
    ir: migrateArchitectureIR(snapshotResult.ir),
    traceability: snapshotResult.traceability,
    presentation: architecturePresentationSchema.parse(snapshotResult.presentation),
    irVersion: Number(snapshotResult.irVersion),
    document: currentDocument?.markdown ?? "",
    documentVersion: Number(documentRow?.current_version ?? 0),
    documentSource: currentDocument?.source ?? "legacy",
    recoveryScope: { kind: "account", userId: user.id, workspaceId: project.workspace_id },
  };
}

export async function loadSharedDiagram(tokenHash: string): Promise<Diagram | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc("read_shared_diagram", { target_token_hash: tokenHash });
  const shared = data?.[0] as { diagram_id: string; diagram_title: string; diagram_payload: unknown } | undefined;
  if (error || !shared) return null;
  const payload = shared.diagram_payload as Record<string, unknown>;
  return diagramSchema.safeParse({ ...payload, id: shared.diagram_id, title: shared.diagram_title }).data ?? null;
}
