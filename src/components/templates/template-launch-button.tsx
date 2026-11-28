"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { captureProductEvent } from "@/lib/analytics/product";
import { architectureIRFromDiagram, presentationFromDiagram } from "@/lib/architecture-ir/snapshot";
import type { DiagramTemplate } from "@/lib/domain/templates";
import { useHydrated } from "@/lib/ui/use-hydrated";
import { saveDraft } from "@/lib/storage/drafts";

export function TemplateLaunchButton({ template, label = "Use template", document, preview = false }: {
  template: DiagramTemplate;
  label?: string;
  document?: string;
  preview?: boolean;
}) {
  const router = useRouter();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState(false);
  const hydrated = useHydrated();

  async function openTemplate() {
    if (opening) return;
    setOpening(true);
    setError(false);
    try {
      const diagram = structuredClone(template.diagram);
      const now = new Date().toISOString();
      diagram.id = crypto.randomUUID();
      diagram.createdAt = now;
      diagram.updatedAt = now;
      diagram.version = 1;
      const ir = architectureIRFromDiagram(diagram, undefined, "deterministic-template");
      ir.intent.summary = template.description;
      ir.provenance.templateId = template.id;
      const architecture = { ir, irVersion: 1, presentation: presentationFromDiagram(diagram) };
      await saveDraft({ id: diagram.id, diagram, architecture, document, prompt: template.description, status: "ready", createdAt: now, updatedAt: now });
      try { sessionStorage.setItem("buildrax-active-draft", diagram.id); } catch { /* The draft is already saved. */ }
      captureProductEvent("template_opened");
      router.push(`/draft/${diagram.id}${preview ? "?preview=1" : ""}`);
    } catch {
      setOpening(false);
      setError(true);
    }
  }

  return <div>
    <Button onClick={openTemplate} disabled={opening || !hydrated}>{opening ? "Opening canvas…" : <>{label} <ArrowRight size={15} /></>}</Button>
    {error && <p role="alert">The draft couldn’t be saved on this device. Try opening it again.</p>}
  </div>;
}
