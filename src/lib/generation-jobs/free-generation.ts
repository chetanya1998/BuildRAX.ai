import { runArchitectureSynthesis } from "@/lib/ai/gateway";
import { ResponsesArchitectureProvider } from "@/lib/ai/openai-provider";
import { classifyAIError } from "@/lib/ai/errors";
import { localFreeCandidates } from "@/lib/generation-jobs/policy";
import { createGenerationJobSchema, publicFailureMessage } from "@/lib/generation-jobs/schema";
import { apiError, HttpError, inputValidationError, readJson } from "@/lib/server/http";
import { assertSharedRateLimit, assertSharedRateScopes } from "@/lib/server/rate-limit";
import { createGenerationReceipt } from "@/lib/server/generation-receipt";

import { queueGuest } from "./guest-queue";
import { admitGuest } from "@/lib/server/guest-credits";

export async function freeGeneration(request: Request, environment: "local" | "hosted" | "background") {
  const hosted = environment !== "local";
  const deadline = Date.now() + (hosted ? 210_000 : 270_000);
  try {
    const parsed = createGenerationJobSchema.safeParse(await readJson(request, 76_000));
    if (!parsed.success) return inputValidationError(parsed.error);
    const { model, request: input, idempotencyKey: requestId } = parsed.data;
    if (!model || model === "basic" || model === "claude") throw new HttpError(400, "Choose Auto or a free model.");
    const candidates = localFreeCandidates(model);
    if (!candidates.length) throw new HttpError(503, "Free AI is currently unavailable.");
    if (environment==="hosted") {
      const scopes = await admitGuest(request);
      return await queueGuest(request,parsed.data,scopes);
    } else if (!hosted) {
      await assertSharedRateLimit(request, "local-generation", {limit: 12, windowSeconds: 600});
    }
    const exhausted = new Set<string>();
    while (candidates.length) {
      const {config} = candidates.shift()!;
      if (exhausted.has(config.id)) continue;
      request.signal.throwIfAborted();
      if (deadline - Date.now() < 8000) throw new HttpError(504, "Free AI took too long. Try a shorter prompt or a basic draft.");
      try {
        const { data, meta } = await runArchitectureSynthesis(input, {
          requestId, background: environment === "background", signal: request.signal, timeoutMs: Math.min(deadline - Date.now(), config.id === "groq" ? 92_000 : 100_000),
          provider: new ResponsesArchitectureProvider(config),
          admitLiveProvider: async () => {
            if (hosted) {
              await assertSharedRateScopes(["guest-ai:provider"], {limit: 100, windowSeconds: 600});
              return;
            }
            await assertSharedRateScopes(["local-free:daily"], {limit: 200, costUnits: 5, costLimit: 200, windowSeconds: 86400});
          },
        });
        const { ir, traceability, presentation, diagram, artifact: {checksums} } = data;
        const generationReceipt = createGenerationReceipt({requestId, irChecksum: checksums.ir, diagramChecksum: checksums.diagram});
        return Response.json({artifact: { ir, traceability, presentation, diagram, checksums, generationReceipt }, meta}, {headers: {"cache-control":"no-store"}});
      } catch (error) {
        if (error instanceof HttpError) throw error;
        const code = classifyAIError(error);
        const status = error && typeof error === "object" && "status" in error ? error.status : null;
        console.warn("Free generation", config.id, config.model, code, typeof status === "number" ? status : null);
        if (code === "provider_rate_limited") {
          const daily = error instanceof Error && /per.day|daily|free-models-per-day|requests per day|tokens per day/i.test(error.message);
          if (daily) exhausted.add(config.id);
          if (!candidates.some(next => !exhausted.has(next.config.id))) {
            throw new HttpError(429, daily ? "The available free AI quota is exhausted. Try later or choose Basic draft." : "Free AI is temporarily rate limited. Please try again later.");
          }
        }
        if (code === "content_blocked" || code === "provider_cancelled" || !candidates.some(next => !exhausted.has(next.config.id)))
          throw new HttpError(code === "content_blocked" ? 422 : 502, code === "provider_failure" ? "The free AI service could not complete this design. Your balance is unchanged." : publicFailureMessage(code));
      }
    }
    throw new HttpError(503, "Free models are unavailable.");
  } catch (error) { return apiError(error); }
}
