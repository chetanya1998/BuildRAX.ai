"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { captureProductEvent } from "@/lib/analytics/product";
import type { DiagramTemplate } from "@/lib/domain/templates";
import type { ReferenceView } from "@/lib/reference-design/architecture";
import { useHydrated } from "@/lib/ui/use-hydrated";

export function TemplateLaunchButton({ template, label = "Use template", document, preview = false, view, variant }: {
  template: DiagramTemplate;
  label?: string;
  document?: string;
  preview?: boolean;
  view?: ReferenceView;
  variant?: "primary" | "secondary" | "tertiary";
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
      const { createTemplateDraft } = await import("@/lib/reference-design/draft");
      const id = await createTemplateDraft(template, document, view);
      try { sessionStorage.setItem("buildrax-active-draft", id); } catch { /* The draft is already saved. */ }
      captureProductEvent(template.id.startsWith("system-design/") ? "pattern_opened" : "template_opened");
      router.push(`/draft/${id}${preview ? "?preview=1" : ""}`);
    } catch {
      setOpening(false);
      setError(true);
    }
  }

  return <div>
    <Button variant={variant} onClick={openTemplate} disabled={opening || !hydrated}>{opening ? "Opening canvas…" : <>{label} <ArrowRight size={15} /></>}</Button>
    {error && <p role="alert">The draft couldn’t be saved on this device. Try opening it again.</p>}
  </div>;
}
