"use client";

import { ArrowLeft, CircleAlert, Clock3 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { ArchitectureActivity, type ArchitectureActivityStep } from "@/components/ui/architecture-activity";
import { Brand } from "@/components/ui/brand";
import { Button, ButtonLink } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { captureProductEvent } from "@/lib/analytics/product";
import { freeGenerationModels } from "@/lib/ai/model-catalog";
import { publicGenerationJobSchema, type GenerationResult } from "@/lib/generation-jobs/schema";
import { clearGenerationSession, readGenerationSession, rememberGenerationSession } from "./generation-session";
import { saveArchitecture } from "./save-architecture";
import styles from "./generation-canvas.module.css";

const jobsPath = "/api/v1/generation-jobs";
const headers = { "content-type": "application/json" };
const submitting = "Submitting your prompt…";
const cancelled = "Generation was cancelled. Completed stages are retained for retry.";
const stages = {
  accepted: { step: "plan", message: "Waiting for a generation slot…" },
  evidence: { step: "plan", message: "Identifying requirements…" },
  requirements: { step: "plan", message: "Preparing your constraints…" },
  context: { step: "design", message: "Choosing architecture patterns…" },
  rules: { step: "design", message: "Designing components and data flows…" },
  synthesis: { step: "check", message: "Checking the architecture…" },
  validation: { step: "layout", message: "Arranging the canvas…" },
  layout: { step: "layout", message: "Preparing the draft…" },
  published: { step: "layout", message: "The architecture is ready to inspect." },
} satisfies Record<string, { step: ArchitectureActivityStep; message: string }>;
const fieldLabels: Record<string, string> = {
  prompt: "Architecture description", model: "Generation model", productType: "Product type",
  preferredStack: "Preferred stack", cloudProvider: "Cloud provider", scale: "Scale",
  tenancy: "Tenancy", dataSensitivity: "Data sensitivity", templateId: "Template",
};

type Command = "start" | "resume" | "retry" | "cancel";
type View = {
  status: "working" | "opening" | "cancelling" | "error" | "cancelled" | "missing";
  message: string;
  step: ArchitectureActivityStep;
  progress: number;
  model: string;
  jobId?: string;
  templateId?: string;
  diagram?: GenerationResult["artifact"]["diagram"];
  recovery?: "resume" | "retry";
};
const initialView: View = { status: "working", message: submitting, step: "plan", progress: 0, model: "" };
const jobIdResponse = z.object({ job: z.object({ id: z.uuid() }) });

async function requestJson(url: string, init: RequestInit, signal: AbortSignal, timeout = 12_000) {
  const response = await fetch(url, { ...init, signal: AbortSignal.any([signal, AbortSignal.timeout(timeout)]) });
  const body = await response.json().catch(() => null);
  signal.throwIfAborted();
  if (!response.ok) {
    const firstFieldError = Object.entries<string[]>(body?.fieldErrors ?? {}).find(([, errors]) => errors.length > 0);
    if (firstFieldError) throw new Error(`${fieldLabels[firstFieldError[0]] ?? firstFieldError[0]}: ${firstFieldError[1][0]}`);
    const stage = body?.stage ? `${body.stage.replaceAll("-", " ")}: ` : "";
    const retryAfter = response.headers.get("retry-after");
    const suffix = body?.code === "service_unavailable" ? " You can still begin from a template or a blank canvas."
      : retryAfter && /^\d+$/.test(retryAfter) ? ` Try again in ${retryAfter} seconds.` : "";
    throw new Error(`${stage}${body?.error || "Generation failed."}${suffix}`);
  }
  return body;
}

function waitForPoll(signal: AbortSignal, interval=450) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const onAbort = () => {
      window.clearTimeout(timeout);
      reject(signal.reason);
    };
    const timeout = window.setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, interval);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function completedModelLabel({ provider, model }: GenerationResult["meta"]) {
  if (provider === "deterministic") return "Basic draft";
  if (provider === "groq") return "Groq · GPT-OSS 120B";
  if (provider === "anthropic") return "Claude";
  return freeGenerationModels.find((candidate) => candidate.model === model)?.label ?? model;
}

export function GenerationCanvas({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const [view, setView] = useState(initialView);
  const [command, setCommand] = useState<{ action: Command }>({ action: "start" });
  const guestSessionExpiresAt = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function execute() {
      // Defer any request until this route mounts and skip effects discarded by React.
      await Promise.resolve();
      if (signal.aborted) return;
      const session = readGenerationSession(attemptId);
      if (!session) {
        setView({ ...initialView, status: "missing", message: "This generation session is no longer available in this tab." });
        return;
      }

      const { authenticated, modelLabel, submission } = session;
      const templateId = submission.request.templateId;
      let jobId = session.jobId;
      const { action } = command;
      setView((current) => ({ ...current, model: modelLabel, templateId, jobId }));

      try {
        if (!authenticated && guestSessionExpiresAt.current <= Date.now()) {
          const guest = await requestJson("/api/v1/guest-session", { method: "POST" }, signal);
          const expiresAt = Number(guest?.expiresAt);
          if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) throw new Error("A secure guest session could not be created.");
          guestSessionExpiresAt.current = expiresAt;
        }

        if (!authenticated && submission.model && submission.model !== "basic") {
          if (action === "cancel") {
            setView({ ...initialView, status: "cancelled", message: "Generation cancelled.", recovery: "retry" });
            return;
          }
          setView({ ...initialView, jobId: attemptId, step: "design", progress: 35, model: modelLabel, message: "Designing with a free AI model…" });
          let result = session.guestFree && jobId && action!=="retry" ? {pending:true,job:jobId}
            : await requestJson(session.guestFree ? "/api/v1/guest-generation" : "/api/v1/local-generation", {
              method:"POST",headers,body:JSON.stringify(submission),
            }, signal, session.guestFree ? 15000 : 285000);
          if (session.guestFree && result.pending) {
            const job=result.job;
            rememberGenerationSession({...session,jobId:job});
            const started=Date.now();
            while(result.pending){
              const seconds=Math.floor((Date.now()-started)/1000);
              if(seconds>240) throw new Error("Free AI took too long to finish. Please try again later.");
              setView(current=>({...current,message:"Designing with a free AI model… "+seconds+"s"}));
              await waitForPoll(signal,2500);
              result=await requestJson("/api/v1/guest-generation?job="+encodeURIComponent(job),{method:"GET",cache:"no-store"},signal);
            }
          }
          const {artifact,meta}=result;
          setView({ ...initialView, status: "opening", step: "layout", progress: 100, diagram: artifact.diagram,
            model: completedModelLabel(meta), message: "Opening your canvas…" });
          const href = await saveArchitecture({ diagram: artifact.diagram, authenticated: false, prompt: submission.request.prompt, artifact, signal });
          signal.throwIfAborted();
          clearGenerationSession(attemptId);
          router.replace(session.view === "components" ? `${href}?view=components` : href);
          return;
        }

        if (!jobId) {
          const body = await requestJson(jobsPath, { method: "POST", headers, body: JSON.stringify(submission) }, signal);
          const parsed = jobIdResponse.safeParse(body);
          if (!parsed.success) throw new Error("Generation job creation returned an invalid response.");
          jobId = parsed.data.job.id;
          rememberGenerationSession({ ...session, jobId });
          setView((current) => ({ ...current, jobId }));
          captureProductEvent("generation_requested");
        }

        const jobPath = `${jobsPath}/${jobId}`;
        if (action === "cancel") {
          await requestJson(`${jobPath}/cancel`, { method: "POST", headers }, signal);
          setView((current) => ({ ...current, status: "cancelled", message: cancelled, recovery: "retry" }));
          return;
        }
        if (action === "retry") await requestJson(`${jobPath}/retry`, { method: "POST", headers }, signal);

        let workerError: unknown;
        let workerStarted = false;
        const deadline = Date.now() + 75_000;
        while (!signal.aborted) {
          const body = await requestJson(jobPath, { headers }, signal);
          const parsed = publicGenerationJobSchema.safeParse(body?.job);
          if (!parsed.success) throw new Error("Generation returned an invalid status payload.");
          const job = parsed.data;
          const { step, message } = stages[job.stage];
          const nextView = {
            ...initialView, step, progress: job.progress, model: modelLabel, templateId, jobId,
            message: job.status === "running" && job.stage === "accepted" ? "Reading your prompt…" : message,
          };

          if (job.status === "completed") {
            if (!job.result) throw new Error("Generation completed without a validated result.");
            const { artifact, meta } = job.result;
            setView({ ...nextView, status: "opening", progress: 100, diagram: artifact.diagram, model: completedModelLabel(meta),
              message: authenticated ? "Saving to your workspace…" : "Opening your canvas…" });
            const href = await saveArchitecture({ diagram: artifact.diagram, authenticated, prompt: submission.request.prompt, artifact, signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) });
            signal.throwIfAborted();
            captureProductEvent("generation_completed");
            clearGenerationSession(attemptId);
            router.replace(session.view === "components" ? `${href}?view=components` : href);
            return;
          }
          if (job.status === "failed") {
            setView({ ...nextView, status: "error", message: job.error?.message ?? "Generation failed. Retry from the last completed stage.", recovery: "retry" });
            return;
          }
          if (job.status === "cancelled") {
            setView({ ...nextView, status: "cancelled", message: cancelled, recovery: "retry" });
            return;
          }
          setView(nextView);
          if (job.status === "queued" && workerError) throw workerError;
          if (!workerStarted) {
            // A generation lease lets the same job safely resume after refresh.
            workerStarted = true;
            void fetch(`${jobPath}/run`, { method: "POST", headers, signal })
              .then(async (response) => {
                if (!response.ok) {
                  const error = await response.json().catch(() => null);
                  throw new Error(error?.error || "Could not start the generation worker.");
                }
              })
              .catch((error) => { workerError = error; });
          }
          if (Date.now() >= deadline) throw new Error("Generation is taking longer than expected. Resume status to check your canvas.");
          await waitForPoll(signal);
        }
      } catch (error) {
        if (signal.aborted) return;
        const message = error instanceof Error && error.name !== "TimeoutError" ? error.message : "The request timed out. Try again to check your canvas.";
        setView((current) => ({ ...current, status: "error", message, recovery: !authenticated && submission.model && submission.model !== "basic" ? "retry" : "resume" }));
      }
    }

    void execute();
    return () => controller.abort();
  }, [attemptId, command, router]);

  function run(action: Command) {
    const message = action === "cancel" ? "Cancelling generation…" : action === "retry" ? "Retrying from the last completed step…" : view.diagram ? "Opening your canvas…" : "Checking generation status…";
    setView((current) => ({ ...current, status: action === "cancel" ? "cancelling" : view.diagram ? "opening" : "working", message }));
    setCommand({ action });
  }

  const promptHref = view.templateId ? `/?template=${encodeURIComponent(view.templateId)}#design` as const : "/#design";
  const active = view.status === "working" || view.status === "opening" || view.status === "cancelling";
  const { recovery } = view;
  const recoveryLabel = recovery === "retry" ? "Retry generation" : view.diagram ? "Retry opening canvas" : view.jobId ? "Resume status" : "Try again";
  const canCancel = view.status === "working" && view.jobId || view.status === "cancelling";

  return <div className={styles.workspace}>
    <a className="skip-link" href="#main">Skip to content</a>
    <header className={styles.toolbar}>
      <Brand />
      <div className={styles.toolbarActions}>
        <ButtonLink href={promptHref} variant="tertiary"><ArrowLeft size={16} /> Edit prompt</ButtonLink>
        <ThemeToggle />
      </div>
    </header>
    <main className={styles.canvas} id="main" tabIndex={-1}>
      <div className={styles.panel}>
        <h1>New architecture</h1>
        {(active || view.diagram) && <ArchitectureActivity kind="generation" step={view.step} message={active ? view.message : "Architecture generated"} model={view.model} progress={view.progress} diagram={view.diagram} />}
        {!active && <div className={styles.feedback} data-error={view.status === "error"}>
          {view.status === "error" ? <CircleAlert aria-hidden="true" size={21} /> : <Clock3 aria-hidden="true" size={21} />}
          <p role="status">{view.message}</p>
        </div>}
        {(canCancel || !active && recovery) && <div className={styles.actions}>
          {canCancel && <Button variant="secondary" disabled={view.status === "cancelling"} onClick={() => run("cancel")}>Cancel generation</Button>}
          {!active && recovery && <Button onClick={() => run(recovery)}>{recoveryLabel}</Button>}
        </div>}
      </div>
    </main>
  </div>;
}
