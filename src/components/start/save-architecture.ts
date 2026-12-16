import { architectureIRFromDiagram, presentationFromDiagram } from "@/lib/architecture-ir/snapshot";
import type { Diagram } from "@/lib/domain/schema";
import type { GenerationResult } from "@/lib/generation-jobs/schema";
import { saveDraft } from "@/lib/storage/drafts";

type SaveOptions = {
  diagram: Diagram;
  authenticated: boolean;
  prompt?: string;
  artifact?: GenerationResult["artifact"];
  signal?: AbortSignal;
};

export async function saveArchitecture({ diagram, authenticated, prompt, artifact, signal }: SaveOptions) {
  const ir = artifact?.ir ?? architectureIRFromDiagram(diagram);
  const presentation = artifact?.presentation ?? presentationFromDiagram(diagram);
  const traceability = artifact?.traceability;
  const generationReceipt = artifact?.generationReceipt;

  if (authenticated) {
    const response = await fetch("/api/v1/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        idempotencyKey: diagram.id,
        artifact: { ir, presentation, traceability, diagram },
        generationReceipt,
      }),
      signal,
    });
    const body = await response.json();
    if (!response.ok || !body.project?.projectId) throw new Error(body.error || "The project could not be saved.");
    return `/projects/${body.project.projectId}/canvas` as const;
  }

  const draftId = diagram.id;
  await saveDraft({
    id: draftId,
    startedBlank: !artifact && !prompt && !diagram.nodes.length && !diagram.primitives.length,
    diagram,
    architecture: { ir, presentation, irVersion: 1, traceability, checksums: artifact?.checksums, generationReceipt },
    prompt,
    status: "ready",
    createdAt: diagram.createdAt,
    updatedAt: diagram.updatedAt,
  });
  try { sessionStorage.setItem("buildrax-active-draft", draftId); } catch { /* The IndexedDB draft is already committed. */ }
  return `/draft/${draftId}` as const;
}
