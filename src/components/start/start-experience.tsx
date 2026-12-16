"use client";

import { ArrowRight, ChevronDown, GitBranch, LayoutTemplate, PencilRuler, Sparkles } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { createDiagram } from "@/lib/domain/factory";
import { getTemplate } from "@/lib/domain/templates";
import type { GenerationRequest } from "@/lib/domain/schema";
import { useGuestCredits } from "@/components/ui/guest-credits";
import { useHydrated } from "@/lib/ui/use-hydrated";
import { groqModel, claudeModel, freeGenerationModels, generationModelLabel, generationModelSchema, type GenerationModel, type GenerationModelAvailability } from "@/lib/ai/model-catalog";
import { rememberGenerationSession } from "./generation-session";
import { saveArchitecture } from "./save-architecture";
import styles from "./start.module.css";

const inputStorageKey = "buildrax-start-input";
const examplePrompt = "Design a booking app for small clinics. Patients book online, staff manage schedules, and double bookings must be prevented.";
type ComposerInput = {
  prompt: string;
  model: GenerationModel;
  view: "highLevel" | "components";
  productType: string;
  preferredStack: string;
  cloudProvider: string;
  scale: string;
  tenancy: NonNullable<GenerationRequest["tenancy"]> | "";
  dataSensitivity: NonNullable<GenerationRequest["dataSensitivity"]> | "";
};
const emptyInput: ComposerInput = { prompt: "", view: "highLevel", model: "auto", productType: "", preferredStack: "", cloudProvider: "", scale: "", tenancy: "", dataSensitivity: "" };
const unavailableModels = { openrouter: false, claude: false, paidAuto: false };
const subscribeToInput = () => () => undefined;
const emptySnapshot = () => null;

function readInputSnapshot() {
  try { return sessionStorage.getItem(inputStorageKey); } catch { return null; }
}

function readInput(snapshot: string | null): ComposerInput {
  if (!snapshot) return emptyInput;
  try {
    const input = { ...emptyInput, ...JSON.parse(snapshot) };
    return { ...input, model: generationModelSchema.catch("auto").parse(input.model) };
  } catch { return emptyInput; }
}

export function StartExperience({ initialTemplate, authenticated = false, models = unavailableModels }: { initialTemplate?: string; authenticated?: boolean; models?: GenerationModelAvailability }) {
  const router = useRouter();
  const snapshot = useSyncExternalStore(subscribeToInput, readInputSnapshot, emptySnapshot);
  const [editedInput, setEditedInput] = useState<ComposerInput | null>(null);
  const input = editedInput ?? readInput(snapshot);
  const { prompt, productType, preferredStack, cloudProvider, scale, tenancy, dataSensitivity } = input;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const hydrated = useHydrated();
  const selected = getTemplate(initialTemplate ?? "");
  const hasFree = models.openrouter || !!models.groq;
  const localGuest = !authenticated && models.localGuest && hasFree;
  const guestFree = !authenticated && !!models.guestFree && hasFree;
  const credits = useGuestCredits(guestFree);
  const canChoose = authenticated || localGuest || guestFree;
  const canUseAuto = canChoose && (hasFree || models.paidAuto);
  const availableSelection = input.model === "auto" || input.model === "basic" || (input.model === "claude" ? authenticated && models.claude : input.model === "groq" ? models.groq : models.openrouter);
  const model = canChoose && availableSelection && input.model !== "auto"
    ? input.model : canUseAuto ? "auto" : "basic";
  function editInput<Key extends keyof ComposerInput>(key: Key, value: ComposerInput[Key]) {
    const next = { ...input, [key]: value };
    setEditedInput(next);
    setError("");
    try { sessionStorage.setItem(inputStorageKey, JSON.stringify(next)); } catch { /* Keep editing in memory. */ }
  }

  function generate() {
    if (busy || (model !== "basic" && credits?.remaining === 0)) return;
    if (prompt.trim().length < 12 && !selected) {
      setError("Describe the system in at least 12 characters or choose a template.");
      return;
    }

    const attemptId = crypto.randomUUID();
    rememberGenerationSession({
      authenticated, guestFree,
      view: input.view,
      modelLabel: generationModelLabel(model),
      submission: {
        idempotencyKey: attemptId,
        mode: model === "basic" ? "auto" : "provider",
        ...(canChoose ? { model } : {}),
        request: {
          prompt: prompt.trim() ? prompt : selected!.description,
          productType: productType.trim() || undefined,
          preferredStack: preferredStack.trim() || undefined,
          cloudProvider: cloudProvider || undefined,
          scale: scale || undefined,
          tenancy: tenancy || undefined,
          dataSensitivity: dataSensitivity || undefined,
          templateId: selected?.id,
        },
      },
    });
    setError("");
    setBusy(true);
    router.push(`/canvas/generating/${attemptId}`);
  }

  async function openStarter(fromTemplate = false) {
    setError("");
    setBusy(true);
    try {
      const template = fromTemplate ? selected : undefined;
      const now = new Date().toISOString();
      const diagram = template
        ? { ...structuredClone(template.diagram), id: crypto.randomUUID(), version: 1, createdAt: now, updatedAt: now }
        : createDiagram("Untitled architecture");
      router.push(await saveArchitecture({ diagram, authenticated, prompt: template?.description }));
    } catch (error) {
      setBusy(false);
      setError(error instanceof Error ? error.message : authenticated ? "The workspace project could not be created." : "Browser storage is unavailable or full. A new draft could not be saved.");
    }
  }

  return <div>
      {selected && <div className={styles.selectedTemplate}>
        <div><strong>{selected.name}</strong><span>{selected.description}</span></div>
        <Button onClick={() => void openStarter(true)} disabled={!hydrated || busy}>Open template canvas <ArrowRight size={15} /></Button>
      </div>}
      <div className={styles.entryPaths}>
        Already have code?
        <Link href="/import-repository" aria-label="Reverse engineer a repository"><GitBranch size={17}/> Reverse engineer a repository <ArrowRight size={15}/></Link>
      </div>
      <div className={styles.composer}>
        <div className={styles.promptHeading}>
          <label htmlFor="architecture-prompt">Architecture prompt</label>
          <span>{prompt.length.toLocaleString("en-US")} / 12,000</span>
        </div>
        <textarea id="architecture-prompt" maxLength={12000} onKeyDown={(event) => { if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && !event.nativeEvent.isComposing) generate(); }} value={prompt} readOnly={!hydrated} disabled={busy} onChange={(event) => editInput("prompt", event.target.value)} placeholder="Describe your product, who uses it, and what happens when they make a request…" />
        <div className={styles.viewPicker} role="group" aria-label="Open first">
          <button type="button" disabled={!hydrated || busy} aria-pressed={input.view === "highLevel"} onClick={() => editInput("view", "highLevel")}>High-level design</button>
          <button type="button" disabled={!hydrated || busy} aria-pressed={input.view === "components"} onClick={() => editInput("view", "components")}>Component design</button>
        </div>
        <div className={styles.composerFooter}>
          <div className={styles.composerTools}>
            <label className={styles.modelPicker}>
              <Sparkles size={15} aria-hidden="true" />
              <span className="sr-only">Generation model</span>
              <select value={model} disabled={!hydrated || busy} onChange={(event) => editInput("model", generationModelSchema.parse(event.target.value))}>
                <option value="auto" disabled={!canUseAuto}>Auto</option>
                <option value="basic">Basic draft</option>
                <optgroup label={authenticated && !models.openrouter ? "OpenRouter · Setup required" : "OpenRouter · Free models"} disabled={!canChoose || !models.openrouter}>
                  {freeGenerationModels.map(({ id, label }) => <option value={id} key={id}>{label} · Free</option>)}
                </optgroup>
                {models.groq && <optgroup label="Groq" disabled={!canChoose}>
                  <option value={groqModel.id}>{groqModel.label} · Free</option>
                </optgroup>}
                <optgroup label={authenticated && !models.claude ? "Anthropic · Setup required" : "Anthropic · Paid model"} disabled={!authenticated || !models.claude}>
                  <option value={claudeModel.id}>Claude · Paid</option>
                </optgroup>
              </select>
              <ChevronDown size={14} aria-hidden="true" />
            </label>
            <Button variant="tertiary" onClick={() => editInput("prompt", examplePrompt)} disabled={!hydrated || busy}>Try an example</Button>
          </div>
          <div className={styles.composerActions}>
            <Button onClick={generate} disabled={!hydrated || busy || (model !== "basic" && credits?.remaining === 0)}>{busy ? "Opening canvas…" : selected ? "Adapt template" : "Generate architecture"} <ArrowRight size={15} /></Button>
          </div>
        </div>
        {error && <div className={styles.error} role="status">{error}</div>}
        {!busy && !error && model === "auto" && <p className={styles.modelHint}>{authenticated && models.paidAuto ? "Auto chooses between free models and Claude." : "Auto chooses a free model."} One prompt generates both views.{models.groq && " If OpenRouter is unavailable, Auto can send your prompt to Groq."}</p>}
        {!busy && !error && model === "basic" && <p className={styles.modelHint}>Basic draft uses preset components without AI.</p>}
      </div>
      <details className={styles.contextPanel}>
        <summary>Add constraints <span>Optional</span></summary>
        <fieldset disabled={busy}>
          <legend className="sr-only">Architecture constraints</legend>
        <div className={styles.contextGrid}>
          <label>Product type<input value={productType} maxLength={80} onChange={(event) => editInput("productType", event.target.value)} placeholder="URL shortener" /></label>
          <label>Preferred stack<input value={preferredStack} maxLength={180} onChange={(event) => editInput("preferredStack", event.target.value)} placeholder="Next.js, PostgreSQL, Redis" /></label>
          <label>Cloud provider<select value={cloudProvider} onChange={(event) => editInput("cloudProvider", event.target.value)}><option value="">Not specified</option><option value="AWS">AWS</option><option value="GCP">GCP</option><option value="Azure">Azure</option><option value="Provider-neutral">Provider-neutral</option></select></label>
          <label>Expected scale<select value={scale} onChange={(event) => editInput("scale", event.target.value)}><option value="">Not specified</option><option value="prototype">Prototype / pilot</option><option value="small">Small</option><option value="medium">Medium / growth</option><option value="large">Large / global</option></select></label>
          <label>Tenancy<select value={tenancy} onChange={(event) => editInput("tenancy", event.target.value as ComposerInput["tenancy"])}><option value="">Not specified</option><option value="single-tenant">Single-tenant</option><option value="multi-tenant">Multi-tenant</option></select></label>
          <label>Data sensitivity<select value={dataSensitivity} onChange={(event) => editInput("dataSensitivity", event.target.value as ComposerInput["dataSensitivity"])}><option value="">Not specified</option><option value="public">Public</option><option value="internal">Internal</option><option value="confidential">Confidential</option><option value="restricted">Restricted</option></select></label>
        </div>
        </fieldset>
      </details>
      <div className={styles.startOptions}>
        <ButtonLink href="/templates" variant="tertiary"><LayoutTemplate size={16} /> Browse templates</ButtonLink>
        <Button variant="tertiary" onClick={() => void openStarter()} disabled={!hydrated || busy}><PencilRuler size={15} /> Blank canvas</Button>
        {selected && <ButtonLink href="/#design" variant="tertiary">Clear template</ButtonLink>}
      </div>
      {guestFree && <p className={styles.guestHint} aria-live="polite">
        {credits ? credits.remaining+"/"+credits.limit+" free AI credits left" : "10 free AI credits per day"} · Resets at midnight UTC.
        {credits?.remaining === 0 ? " Choose Basic draft to continue." : " One credit per successful AI design. Failed generations are free."}
      </p>}
      {localGuest && <p className={styles.guestHint}>Local preview · Free AI uses external providers. Drafts stay in this browser.</p>}
      {!authenticated && !localGuest && !guestFree && <p className={styles.guestHint}>Guests can make basic drafts. <Link href="/sign-in?next=%2F%23design">Sign in for AI generation</Link></p>}
    </div>;
}
