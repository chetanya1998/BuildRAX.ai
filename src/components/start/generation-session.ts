import type { z } from "zod";
import type { createGenerationJobSchema } from "@/lib/generation-jobs/schema";

type GenerationSession = {
  authenticated: boolean;
  guestFree?: boolean;
  modelLabel: string;
  view: "highLevel" | "components";
  submission: z.infer<typeof createGenerationJobSchema>;
  jobId?: string;
};

const key = "buildrax-generation-session";
let fallback: GenerationSession | undefined;

export function rememberGenerationSession(session: GenerationSession) {
  try {
    sessionStorage.setItem(key, JSON.stringify(session));
    fallback = undefined;
  } catch { fallback = session; }
}

export function readGenerationSession(attemptId: string): GenerationSession | undefined {
  if (fallback?.submission.idempotencyKey === attemptId) return fallback;
  try {
    const stored = sessionStorage.getItem(key);
    const session = stored ? JSON.parse(stored) as GenerationSession : undefined;
    if (session?.submission.idempotencyKey === attemptId) return session;
  } catch { /* The attempt is unavailable in this tab. */ }
}

export function clearGenerationSession(attemptId: string) {
  if (!readGenerationSession(attemptId)) return;
  fallback = undefined;
  try { sessionStorage.removeItem(key); } catch { /* The handoff was in memory. */ }
}
