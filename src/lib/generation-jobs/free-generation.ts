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
  const deadline = Date.now() + (environment==="background" ? 210_000 : 54_000);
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
    for (const {config} of candidates) {
      request.signal.throwIfAborted();
      if (hosted && deadline - Date.now() < 4000) throw new HttpError(504, "Free AI took too long. Try a shorter prompt or a basic draft.");
      try {
        const { data, meta } = await runArchitectureSynthesis(input, {
          requestId, background: environment === "background", signal: request.signal, timeoutMs: hosted ? deadline - Date.now() : 90_000,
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
        console.warn("Free generation", config.model, code);
        if (code === "provider_rate_limited") {
          if (error instanceof Error && /per.day|daily|free-models-per-day/i.test(error.message)) {
            throw new HttpError(429, "OpenRouter’s daily free request limit was reached. Try again after the quota resets.");
          }
          if (config === candidates.at(-1)?.config) {
            throw new HttpError(429, "OpenRouter is limiting requests. Please try again later.");
          }
        }
        if (code === "content_blocked" || code === "provider_cancelled" || config === candidates.at(-1)?.config)
          throw new HttpError(code === "content_blocked" ? 422 : 502, code === "provider_failure" ? "The free AI service could not complete this design. Your balance is unchanged." : publicFailureMessage(code));
      }
    }
    throw new HttpError(503, "Free models are unavailable.");
  } catch (error) { return apiError(error); }
}
