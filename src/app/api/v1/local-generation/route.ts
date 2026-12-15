import { localGuestEnabled } from "@/lib/ai/local-guest";
import { runArchitectureSynthesis } from "@/lib/ai/gateway";
import { ResponsesArchitectureProvider } from "@/lib/ai/openai-provider";
import { classifyAIError } from "@/lib/ai/errors";
import { localFreeCandidates } from "@/lib/generation-jobs/policy";
import { createGenerationJobSchema, publicFailureMessage } from "@/lib/generation-jobs/schema";
import { apiError, HttpError, inputValidationError, readJson } from "@/lib/server/http";
import { assertSharedRateLimit, assertSharedRateScopes } from "@/lib/server/rate-limit";
import { createGenerationReceipt } from "@/lib/server/generation-receipt";

// Local experiments never enter the production job queue or reserve workspace credits.
export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (!localGuestEnabled(host) || request.headers.get("origin") !== "http://" + host)
    return new Response(null, { status: 404 });
  try {
    const parsed = createGenerationJobSchema.safeParse(await readJson(request, 76_000));
    if (!parsed.success) return inputValidationError(parsed.error);
    const { model, request: input, idempotencyKey: requestId } = parsed.data;
    if (!model || model === "basic" || model === "claude") throw new HttpError(400, "Choose Auto or a free model.");
    const candidates = localFreeCandidates(model);
    if (!candidates.length) throw new HttpError(503, "Configure a local OpenRouter key to use free models.");
    await assertSharedRateLimit(request, "local-generation", {limit: 12, windowSeconds: 600});
    for (const {config} of candidates) {
      request.signal.throwIfAborted();
      try {
        const { data, meta } = await runArchitectureSynthesis(input, {
          requestId, signal: request.signal, timeoutMs: 90_000,
          provider: new ResponsesArchitectureProvider(config),
          admitLiveProvider: async () => {
            await assertSharedRateScopes(["local-free:daily"], {limit: 200, costUnits: 5, costLimit: 200, windowSeconds: 86400});
          },
        });
        const { ir, traceability, presentation, diagram, artifact: {checksums} } = data;
        const generationReceipt = createGenerationReceipt({requestId, irChecksum: checksums.ir, diagramChecksum: checksums.diagram});
        return Response.json({artifact: { ir, traceability, presentation, diagram, checksums, generationReceipt }, meta}, {headers: {"cache-control":"no-store"}});
      } catch (error) {
        if (error instanceof HttpError) throw error;
        const code = classifyAIError(error);
        console.warn("Local generation", config.model, code);
        if (code === "provider_rate_limited") {
          if (error instanceof Error && /per.day|daily|free-models-per-day/i.test(error.message)) {
            throw new HttpError(429, "OpenRouter’s daily free request limit was reached. Try again after the quota resets.");
          }
          if (config === candidates.at(-1)?.config) {
            throw new HttpError(429, "OpenRouter is limiting requests. Please try again later.");
          }
        }
        if (code === "content_blocked" || code === "provider_cancelled" || config === candidates.at(-1)?.config)
          throw new HttpError(code === "content_blocked" ? 422 : 502, publicFailureMessage(code));
      }
    }
    throw new HttpError(503, "Free models are unavailable.");
  } catch (error) { return apiError(error); }
}
