import "server-only";

import { HttpError } from "@/lib/server/http";
import { configuredAIProvider, selectedAIProvider, type AIProviderConfig } from "@/lib/ai/provider-config";
import { freeGenerationModels, type GenerationModel, type GenerationModelAvailability } from "@/lib/ai/model-catalog";
import type { RequestIdentity } from "@/lib/server/request-identity";
import type { GenerationMode } from "./schema";

function liveGenerationEnabled() {
  return process.env.NODE_ENV !== "production" || process.env.AI_PROVIDER_ENABLED === "true";
}

export function liveGenerationConfig() {
  if (!liveGenerationEnabled()) return;
  return configuredAIProvider();
}

// Use a free-plan key for both explicit selection and Auto fallback.
export function groqFallback() {
  return liveGenerationEnabled() ? selectedAIProvider("groq") : undefined;
}

export function generationModelAvailability(): GenerationModelAvailability {
  const claude = liveGenerationEnabled() && Boolean(selectedAIProvider("claude"));
  return { groq: Boolean(groqFallback()), openrouter: liveGenerationEnabled() && Boolean(selectedAIProvider("nemotron")), claude, paidAuto: claude && process.env.AI_AUTO_ALLOW_CLAUDE === "true" };
}

export function hostedGuestEnabled() {
  return process.env.NODE_ENV === "production" && process.env.GUEST_FREE_AI !== "false" &&
    (Boolean(selectedAIProvider("nemotron")) || Boolean(groqFallback())) && liveGenerationEnabled();
}

export function generationCandidates(choice?: GenerationModel): { choice: string; config: AIProviderConfig }[] {
  if (!liveGenerationEnabled() || choice === "basic") return [];
  if (!choice) {
    const config = liveGenerationConfig();
    return config ? [{ choice: "default", config }] : [];
  }
  if (choice === "auto" && !selectedAIProvider("nemotron") && groqFallback()) return generationCandidates("groq");
  const choices = choice === "auto"
    ? [...freeGenerationModels.map(({ id }) => id), ...(generationModelAvailability().paidAuto ? ["claude" as const] : [])]
    : [choice];
  return choices.flatMap((id) => {
    const config = selectedAIProvider(id);
    return config ? [{ choice: id, config }] : [];
  });
}

// The free pool can find another provider during congestion. It shares
// the account's daily cap, so the local route stops on daily exhaustion.
export function localFreeCandidates(choice: GenerationModel) {
  const candidates = generationCandidates(choice).filter(({config}) =>
    config.id === "groq" || (config.id === "openrouter" && config.model.endsWith(":free")));
  const first = candidates[0];
  if (!first || first.config.id === "groq" || choice !== "auto") return candidates;
  const fallback = (choice: string, model: "openrouter/free" | `${string}:free`) => ({
    choice,
    config: { ...first.config, model, freeFormat: "json_schema" as const },
  });
  const groq = groqFallback();
  if (groq) return [first, {choice:"groq",config:groq}, fallback("free-pool", "openrouter/free")];
  return [first, fallback("free-pool", "openrouter/free"), ...candidates.filter(candidate => candidate.choice === "gemma-fast")];
}

export function generationModeFor(identity: RequestIdentity, requested: GenerationMode, templateId?: string, choice?: GenerationModel) {
  const manual = Boolean(choice && choice !== "auto" && choice !== "basic");
  if (requested === "deterministic" || choice === "basic" || (requested === "auto" && !manual && (!identity.userId || templateId))) return "deterministic";
  if (!identity.userId) throw new HttpError(401, "Sign in to generate with AI.");
  if (generationCandidates(choice).length) return "provider";
  if (requested === "provider" || manual) throw new HttpError(503, "AI generation is temporarily unavailable. Try a template or generate a basic draft.", { "retry-after": "60" });
  return "deterministic";
}
