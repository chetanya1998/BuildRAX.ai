import { DraftLoader } from "@/components/editor/draft-loader";
import { referenceForProject } from "@/lib/reference-design/library";

export default async function DraftPage({ params, searchParams }: { params: Promise<{ draftId: string }>; searchParams: Promise<{ migrate?: string; preview?: string; clone?: string }> }) {
  const { draftId } = await params;
  const { migrate, preview, clone } = await searchParams;
  return <DraftLoader key={draftId} draftId={draftId} migrate={migrate === "1"} startPreview={preview === "1"} pendingReference={typeof clone === "string" ? referenceForProject(clone) : undefined} />;
}
