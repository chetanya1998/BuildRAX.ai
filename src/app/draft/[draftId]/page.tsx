import { DraftLoader } from "@/components/editor/draft-loader";

export default async function DraftPage({ params, searchParams }: { params: Promise<{ draftId: string }>; searchParams: Promise<{ migrate?: string; preview?: string }> }) {
  const { draftId } = await params;
  const { migrate, preview } = await searchParams;
  return <DraftLoader draftId={draftId} migrate={migrate === "1"} startPreview={preview === "1"} />;
}
