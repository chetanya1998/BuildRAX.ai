"use client";

import { ArrowRight, LayoutTemplate, PencilRuler } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { captureProductEvent } from "@/lib/analytics/product";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { createDiagram } from "@/lib/domain/factory";
import { architectureIRFromDiagram, presentationFromDiagram, type ArchitecturePresentation } from "@/lib/architecture-ir/snapshot";
import type { ArchitectureIR } from "@/lib/architecture-ir/schema";
import type { GenerationReceipt } from "@/lib/server/generation-receipt";
import { getTemplate } from "@/lib/domain/templates";
import type { GenerationRequest } from "@/lib/domain/schema";
import { publicGenerationJobSchema } from "@/lib/generation-jobs/schema";
import type { TraceabilityBundle } from "@/lib/intelligence/schema";
import { saveDraft } from "@/lib/storage/drafts";
import { useHydrated } from "@/lib/ui/use-hydrated";
import styles from "./start.module.css";

const inputStorageKey = "buildrax-start-input";
const examplePrompt = "Design a booking app for small clinics. Patients book online, staff manage schedules, and double bookings must be prevented.";
type ComposerInput = {
  prompt: string;
  productType: string;
  preferredStack: string;
  cloudProvider: string;
  scale: string;
  tenancy: NonNullable<GenerationRequest["tenancy"]> | "";
  dataSensitivity: NonNullable<GenerationRequest["dataSensitivity"]> | "";
};
const emptyInput: ComposerInput = { prompt: "", productType: "", preferredStack: "", cloudProvider: "", scale: "", tenancy: "", dataSensitivity: "" };
const subscribeToInput = () => () => undefined;
const emptySnapshot = () => null;

function readInputSnapshot() {
  try { return sessionStorage.getItem(inputStorageKey); } catch { return null; }
}

function readInput(snapshot: string | null): ComposerInput {
  if (!snapshot) return emptyInput;
  try { return { ...emptyInput, ...JSON.parse(snapshot) }; } catch { return emptyInput; }
}

const fieldLabels: Record<string, string> = {
  prompt: "Architecture description",
  productType: "Product type",
  preferredStack: "Preferred stack",
  cloudProvider: "Cloud provider",
  scale: "Scale",
  tenancy: "Tenancy",
  dataSensitivity: "Data sensitivity",
  templateId: "Template",
};

function generationErrorMessage(body: unknown) {
  if (!body || typeof body !== "object") return "Generation failed.";
  const response = body as { error?: string; stage?: string; fieldErrors?: Record<string, string[]> };
  const firstFieldError = Object.entries(response.fieldErrors ?? {}).find(([, messages]) => messages.length > 0);
  if (firstFieldError) return `${fieldLabels[firstFieldError[0]] ?? firstFieldError[0]}: ${firstFieldError[1][0]}`;
  const stage = response.stage ? `${response.stage.replaceAll("-", " ")}: ` : "";
  return `${stage}${response.error || "Generation failed."}`;
}

async function responseBody(response: Response) {
  try { return await response.json() as unknown; }
  catch { return null; }
}

function responseError(response: Response, body: unknown) {
  if (body && typeof body === "object" && (body as { code?: unknown }).code === "service_unavailable") {
    return `${generationErrorMessage(body)} You can still begin from a template or a blank canvas.`;
  }
  const retryAfter = response.headers.get("retry-after");
  const suffix = retryAfter && /^\d+$/.test(retryAfter) ? ` Try again in ${retryAfter} seconds.` : "";
  return `${generationErrorMessage(body)}${suffix}`;
}

type CompletedGeneration = {
  artifact: { ir: ArchitectureIR; presentation: ArchitecturePresentation; traceability?: TraceabilityBundle; diagram: ReturnType<typeof createDiagram>; checksums?: { ir: string; presentation: string; diagram: string; evidence?: string; requirements?: string }; generationReceipt?: GenerationReceipt };
  sourcePrompt: string;
};

const stageMessages: Record<string, string> = {
  accepted: "Starting your draft…",
  evidence: "Reading your prompt…",
  requirements: "Identifying requirements…",
  context: "Preparing your constraints…",
  rules: "Choosing architecture patterns…",
  synthesis: "Designing components and flows…",
  validation: "Checking the architecture…",
  layout: "Arranging the canvas…",
  published: "The architecture is ready to inspect.",
};

function waitForPoll(signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      window.clearTimeout(timeout);
      reject(new DOMException("Polling cancelled", "AbortError"));
    };
    const timeout = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, 450);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export function StartExperience({ initialTemplate, authenticated = false }: { initialTemplate?: string; authenticated?: boolean }) {
  const router = useRouter();
  const snapshot = useSyncExternalStore(subscribeToInput, readInputSnapshot, emptySnapshot);
  const [editedInput, setEditedInput] = useState<ComposerInput | null>(null);
  const input = editedInput ?? readInput(snapshot);
  const { prompt, productType, preferredStack, cloudProvider, scale, tenancy, dataSensitivity } = input;
  const [state, setState] = useState<"idle" | "generating" | "opening" | "error" | "cancelled">("idle");
  const [message, setMessage] = useState("");
  const [progress, setProgress] = useState(0);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [recovery, setRecovery] = useState<"retry" | "resume" | null>(null);
  const operation = useRef(0);
  const pollController = useRef<AbortController | null>(null);
  const activePrompt = useRef("");
  const guestSessionExpiresAt = useRef(0);

  useEffect(() => () => pollController.current?.abort(), []);

  const [completedGeneration, setCompletedGeneration] = useState<CompletedGeneration | null>(null);
  const hydrated = useHydrated();
  const selected = getTemplate(initialTemplate ?? "");

  function editInput<Key extends keyof ComposerInput>(key: Key, value: ComposerInput[Key]) {
    operation.current += 1;
    pollController.current?.abort();
    setRecovery(null);
    const next = { ...input, [key]: value };
    setEditedInput(next);
    setActiveJobId(null);
    setCompletedGeneration(null);
    setState("idle");
    try { sessionStorage.setItem(inputStorageKey, JSON.stringify(next)); } catch { /* Keep editing in memory. */ }
  }

  async function generationHeaders() {
    if (!authenticated && guestSessionExpiresAt.current <= Date.now()) {
      const response = await fetch("/api/v1/guest-session", { method: "POST" });
      const body = await responseBody(response);
      if (!response.ok) throw new Error(responseError(response, body));
      const expiresAt = body && typeof body === "object" && "expiresAt" in body ? Number(body.expiresAt) : 0;
      if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new Error("A secure guest session could not be created.");
      guestSessionExpiresAt.current = expiresAt;
    }
    return { "content-type": "application/json" };
  }

  async function openDiagram(diagram: ReturnType<typeof createDiagram>, sourcePrompt?: string, artifact?: {
    ir: ArchitectureIR;
    presentation: ArchitecturePresentation;
    traceability?: TraceabilityBundle;
    checksums?: { ir: string; presentation: string; diagram: string; evidence?: string; requirements?: string };
    generationReceipt?: GenerationReceipt;
  }) {
    const resolvedArtifact = artifact ?? {
      ir: architectureIRFromDiagram(diagram),
      presentation: presentationFromDiagram(diagram),
    };
    if (authenticated) {
      setMessage("Saving a new project to your workspace…");
      const response = await fetch("/api/v1/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          // The diagram ID is already a UUID and remains stable if this exact
          // creation request is replayed after an uncertain network response.
          idempotencyKey: diagram.id,
          artifact: { ir: resolvedArtifact.ir, presentation: resolvedArtifact.presentation, traceability: resolvedArtifact.traceability, diagram },
          generationReceipt: resolvedArtifact.generationReceipt,
        }),
      });
      const body = await response.json();
      if (!response.ok || !body.project?.projectId) throw new Error(body.error || "The project could not be saved.");
      router.push(`/projects/${body.project.projectId}/canvas`);
      return;
    }
    const draftId = diagram.id;
    await saveDraft({
      id: draftId,
      diagram,
      architecture: {
        ir: resolvedArtifact.ir,
        presentation: resolvedArtifact.presentation,
        irVersion: 1,
        traceability: resolvedArtifact.traceability,
        checksums: resolvedArtifact.checksums,
        generationReceipt: resolvedArtifact.generationReceipt,
      },
      prompt: sourcePrompt,
      status: "ready",
      createdAt: diagram.createdAt,
      updatedAt: diagram.updatedAt,
    });
    try { sessionStorage.setItem("buildrax-active-draft", draftId); } catch { /* The IndexedDB draft is already committed. */ }
    router.push(`/draft/${draftId}`);
  }

  async function monitorGeneration(jobId: string, headers: Record<string, string>, currentOperation: number, signal: AbortSignal) {
    while (operation.current === currentOperation) {
      const response = await fetch(`/api/v1/generation-jobs/${jobId}`, { headers, signal });
      const body = await responseBody(response);
      if (!response.ok) throw new Error(responseError(response, body));
      const parsed = publicGenerationJobSchema.safeParse(body && typeof body === "object" ? (body as { job?: unknown }).job : undefined);
      if (!parsed.success) throw new Error("Generation returned an invalid status payload.");
      const job = parsed.data;
      setProgress(job.progress);
      setMessage(stageMessages[job.stage] ?? "Generation is progressing…");
      if (job.status === "completed") {
        if (!job.result) throw new Error("Generation completed without a validated result.");
        captureProductEvent("generation_completed");
        setRecovery(null);
        await openCompletedGeneration({ artifact: job.result.artifact, sourcePrompt: activePrompt.current });
        return;
      }
      if (job.status === "failed") {
        setRecovery("retry");
        throw new Error(job.error?.message ?? "Generation failed. Retry from the last completed stage.");
      }
      if (job.status === "cancelled") {
        setRecovery("retry");
        setState("cancelled");
        setMessage("Generation was cancelled. Completed stages are retained for retry.");
        return;
      }
      await waitForPoll(signal);
    }
  }

  async function runAndMonitor(jobId: string) {
    const headers = await generationHeaders();
    pollController.current?.abort();
    const controller = new AbortController();
    pollController.current = controller;
    const currentOperation = ++operation.current;
    setState("generating");
    setRecovery(null);
    setMessage("Starting the durable generation workflow…");
    void fetch(`/api/v1/generation-jobs/${jobId}/run`, { method: "POST", headers, signal: controller.signal })
      .catch(() => undefined);
    try {
      await monitorGeneration(jobId, headers, currentOperation, controller.signal);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      if (operation.current !== currentOperation) return;
      setRecovery((current) => current ?? "resume");
      setState("error");
      setMessage(error instanceof Error ? error.message : "Could not read generation progress.");
    }
  }

  async function generate() {
    if (prompt.trim().length < 12 && !selected) {
      setState("error");
      setMessage("Describe the system in at least 12 characters or choose a template.");
      return;
    }
    setState("generating");
    setActiveJobId(null);
    setCompletedGeneration(null);
    setRecovery(null);
    setProgress(0);
    setMessage(stageMessages.accepted);
    try {
      const basePrompt = prompt.trim().length ? prompt : selected!.description;
      const headers = await generationHeaders();
      const request = {
        prompt: basePrompt,
        productType: productType.trim() || undefined,
        preferredStack: preferredStack.trim() || undefined,
        cloudProvider: cloudProvider || undefined,
        scale: scale || undefined,
        tenancy: tenancy || undefined,
        dataSensitivity: dataSensitivity || undefined,
        templateId: selected?.id,
      } satisfies GenerationRequest;
      const response = await fetch("/api/v1/generation-jobs", {
        method: "POST",
        headers,
        body: JSON.stringify({
          idempotencyKey: crypto.randomUUID(),
          request,
          mode: "auto",
        }),
      });
      const body = await responseBody(response);
      if (!response.ok) throw new Error(responseError(response, body));
      const job = body && typeof body === "object" ? (body as { job?: { id?: unknown } }).job : undefined;
      if (!job || typeof job.id !== "string") throw new Error("Generation job creation returned an invalid response.");
      captureProductEvent("generation_requested");
      setActiveJobId(job.id);
      activePrompt.current = basePrompt;
      await runAndMonitor(job.id);
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "Could not generate the diagram.");
    }
  }

  async function cancelGeneration() {
    if (!activeJobId) return;
    operation.current += 1;
    pollController.current?.abort();
    setMessage("Cancelling generation…");
    try {
      const headers = await generationHeaders();
      const response = await fetch(`/api/v1/generation-jobs/${activeJobId}/cancel`, { method: "POST", headers });
      const body = await responseBody(response);
      if (!response.ok) throw new Error(responseError(response, body));
      setRecovery("retry");
      setState("cancelled");
      setMessage("Generation was cancelled. Completed stages are retained for retry.");
    } catch (error) {
      setRecovery("resume");
      setState("error");
      setMessage(error instanceof Error ? error.message : "Generation could not be cancelled.");
    }
  }

  async function recoverGeneration() {
    if (!activeJobId) return;
    try {
      if (recovery === "retry") {
        const headers = await generationHeaders();
        const response = await fetch(`/api/v1/generation-jobs/${activeJobId}/retry`, { method: "POST", headers });
        const body = await responseBody(response);
        if (!response.ok) throw new Error(responseError(response, body));
      }
      await runAndMonitor(activeJobId);
    } catch (error) {
      setState("error");
      setMessage(error instanceof Error ? error.message : "Generation could not be resumed.");
    }
  }

  async function openCompletedGeneration(result: CompletedGeneration) {
    setCompletedGeneration(result);
    setState("opening");
    setMessage("Opening your canvas…");
    const { artifact, sourcePrompt } = result;
    try { await openDiagram(artifact.diagram, sourcePrompt, artifact); }
    catch (error) { setState("error"); setMessage(error instanceof Error ? error.message : "The architecture could not be opened."); }
  }

  async function openStarter(fromTemplate = false) {
    setCompletedGeneration(null);
    setActiveJobId(null);
    setState("opening");
    setMessage("Opening your canvas…");
    try {
      if (fromTemplate && selected) {
        const now = new Date().toISOString();
        const diagram = { ...structuredClone(selected.diagram), id: crypto.randomUUID(), version: 1, createdAt: now, updatedAt: now };
        await openDiagram(diagram, selected.description);
      } else await openDiagram(createDiagram("Untitled architecture"));
    }
    catch (error) { setState("error"); setMessage(error instanceof Error ? error.message : authenticated ? "The workspace project could not be created." : "Browser storage is unavailable or full. A new draft could not be saved."); }
  }

  const generating = state === "generating";
  const busy = generating || state === "opening";
  return <div>
      {selected && <div className={styles.selectedTemplate}>
        <div><strong>{selected.name}</strong><span>{selected.description}</span></div>
        <Button onClick={() => void openStarter(true)} disabled={!hydrated || busy}>Open template canvas <ArrowRight size={15} /></Button>
      </div>}
      <div className={styles.composer}>
        <label htmlFor="architecture-prompt">Architecture prompt</label>
        <textarea id="architecture-prompt" maxLength={3000} value={prompt} readOnly={!hydrated} disabled={busy} onChange={(event) => editInput("prompt", event.target.value)} placeholder="A booking app for small clinics…" />
        <div className={styles.composerFooter}>
          <div className={styles.composerTools}>
            <Button variant="tertiary" onClick={() => editInput("prompt", examplePrompt)} disabled={!hydrated || busy}>Try an example</Button>
            {generating && activeJobId && <Button variant="tertiary" onClick={cancelGeneration}>Cancel generation</Button>}
          </div>
          <div className={styles.composerActions}>
            {generating ? <Button disabled>Generating architecture…</Button> : state === "opening" ? <Button disabled>Opening canvas…</Button> : state === "error" && completedGeneration ? <Button onClick={() => void openCompletedGeneration(completedGeneration)}>Retry opening canvas <ArrowRight size={15} /></Button> : (state === "error" || state === "cancelled") && recovery && activeJobId ? <Button onClick={recoverGeneration}>{recovery === "retry" ? "Retry generation" : "Resume status"} <ArrowRight size={15} /></Button> : <Button onClick={generate} disabled={!hydrated}>{selected ? "Adapt template" : "Generate architecture"} <ArrowRight size={15} /></Button>}
          </div>
        </div>
        {state !== "idle" && <div className={`${styles.status} ${state === "error" ? styles.error : ""}`} role="status">
          {busy && <span className={styles.spinner} aria-hidden="true" />}{message}{generating && progress > 0 ? ` ${progress}%` : ""}
        </div>}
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
      {!authenticated && <p className={styles.guestHint}>Guests can make basic drafts. <Link href="/sign-in?next=%2F%23design">Sign in for AI generation</Link></p>}
    </div>;
}
