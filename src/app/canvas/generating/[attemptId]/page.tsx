import { notFound } from "next/navigation";
import { z } from "zod";
import { GenerationCanvas } from "@/components/start/generation-canvas";

export const metadata = { title: "New architecture" };

export default async function GenerationPage({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  if (!z.uuid().safeParse(attemptId).success) notFound();
  return <GenerationCanvas key={attemptId} attemptId={attemptId} />;
}
