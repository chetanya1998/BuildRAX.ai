import "server-only";

import { HttpError } from "@/lib/server/http";
import type { RequestIdentity } from "@/lib/server/request-identity";
import type { GenerationMode } from "./schema";

export function liveGenerationEnabled() {
  return Boolean(process.env.OPENAI_API_KEY) && (process.env.NODE_ENV !== "production" || process.env.AI_PROVIDER_ENABLED === "true");
}

export function generationModeFor(identity: RequestIdentity, requested: GenerationMode, templateId?: string) {
  if (requested === "deterministic" || (requested === "auto" && (!identity.userId || templateId))) return "deterministic";
  if (!identity.userId) throw new HttpError(401, "Sign in to generate with AI.");
  if (liveGenerationEnabled()) return "provider";
  if (requested === "provider") throw new HttpError(503, "AI generation is temporarily unavailable. Try a template or generate a basic draft.", { "retry-after": "60" });
  return "deterministic";
}
