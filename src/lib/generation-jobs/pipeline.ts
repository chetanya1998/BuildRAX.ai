import "server-only";

import { z } from "zod";
import { buildArchitectureIR, compileArchitectureIR } from "@/lib/architecture-ir/compiler";
import { architecturePresentationSchema, createArchitectureSnapshot, presentationFromDiagram } from "@/lib/architecture-ir/snapshot";
import { ARCHITECTURE_COMPILER_VERSION, SEMANTIC_CATALOG_VERSION, architectureIRSchema } from "@/lib/architecture-ir/schema";
import { validateArchitectureIR } from "@/lib/architecture-ir/validator";
import { AIGatewayConfigurationError, AI_GATEWAY_VERSION, gatewayMetadataSchema, runArchitectureSynthesis } from "@/lib/ai/gateway";
import { AIContentBlockedError, classifyAIError } from "@/lib/ai/errors";
import { ARCHITECTURE_PROMPT_VERSION, validateGeneratedIR } from "@/lib/ai/generation";
import { generationModelSchema } from "@/lib/ai/model-catalog";
import { rankGenerationModels } from "@/lib/ai/model-routing";
import { diagramSchema, generationRequestSchema } from "@/lib/domain/schema";
import { compileContextPack, contextBlocksFromTraceability, contextPackSchema } from "@/lib/intelligence/context";
import { buildInputTraceability } from "@/lib/intelligence/input";
import { evaluateArchitectureRules, matchArchitecturePatterns, ruleProposalSchema } from "@/lib/intelligence/patterns";
import { EVIDENCE_IR_VERSION, REQUIREMENT_IR_VERSION, TRACEABILITY_BUNDLE_VERSION, evidenceIRSchema, requirementIRSchema, traceabilityBundleSchema } from "@/lib/intelligence/schema";
import { createGenerationReceipt, generationReceiptSchema } from "@/lib/server/generation-receipt";
import { HttpError } from "@/lib/server/http";
import { assertSharedRateScopes } from "@/lib/server/rate-limit";
import { checkpointGenerationJob, completeGenerationJob, failGenerationJob, leaseGenerationJob, readCachedSynthesis, readGenerationJob, readGenerationStages } from "./store";
import { generationModeSchema, generationResultSchema, generationValidationSchema } from "./schema";
import { generationCandidates, groqFallback } from "./policy";

const progressByStage = { evidence: 12, requirements: 24, context: 38, rules: 50, synthesis: 68, validation: 82, layout: 94 } as const;
const synthesisStageSchema = z.object({ ir: architectureIRSchema, meta: gatewayMetadataSchema, cacheVersion: z.string().optional(), cacheHit: z.boolean().optional() }).strict();
const patternMatchSchema = z.object({
  patternId: z.string().max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  score: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  matchedTerms: z.array(z.string().min(1).max(80)).max(40),
  explicit: z.boolean(),
  conflicts: z.array(z.string().min(1).max(500)).max(40),
}).strict();
const rulesStageSchema = z.object({
  patterns: z.array(patternMatchSchema).max(12),
  rules: z.array(ruleProposalSchema).max(20),
}).strict().superRefine((value, context) => {
  if (new Set(value.patterns.map((pattern) => pattern.patternId)).size !== value.patterns.length) {
    context.addIssue({ code: "custom", path: ["patterns"], message: "Pattern matches must be unique." });
  }
  if (new Set(value.rules.map((rule) => rule.ruleId)).size !== value.rules.length) {
    context.addIssue({ code: "custom", path: ["rules"], message: "Rule evaluations must be unique." });
  }
});
const checksumSchema = z.string().regex(/^[a-f0-9]{64}$/);
const layoutStageSchema = z.object({
  artifact: z.object({
    ir: architectureIRSchema,
    traceability: traceabilityBundleSchema,
    presentation: architecturePresentationSchema,
    diagram: diagramSchema,
    checksums: z.object({
      ir: checksumSchema,
      presentation: checksumSchema,
      diagram: checksumSchema,
      evidence: checksumSchema,
      requirements: checksumSchema,
    }).strict(),
    generationReceipt: generationReceiptSchema,
  }).strict(),
}).strict();

export async function processGenerationJob(options: { jobId: string; subjectKey: string }) {
  const existing = await readGenerationJob(options.jobId, options.subjectKey);
  if (["completed", "cancelled"].includes(existing.status)) return existing;
  const requestedMode = generationModeSchema.parse(existing.mode);
  const model = generationModelSchema.optional().parse((existing.request_payload as { model?: unknown } | null)?.model);
  const candidates = requestedMode === "provider" && existing.user_id ? generationCandidates(model) : [];
  const workerId = crypto.randomUUID();
  // One live lease pool bounds concurrency even when Auto switches providers.
  const lease = await leaseGenerationJob({ jobId: options.jobId, subjectKey: options.subjectKey, workerId, provider: candidates.length ? "architecture-ai" : "deterministic" });
  if (!lease) return readGenerationJob(options.jobId, options.subjectKey);
  const activeLease = lease;

  try {
    if (requestedMode === "provider" && !candidates.length) throw new AIGatewayConfigurationError("AI generation is disabled or the selected provider key is unavailable.");
    if (requestedMode === "provider" && !existing.user_id) throw new HttpError(403, "A signed-in account is required for AI generation.");
    const payload = activeLease.request_payload as { request?: unknown; mode?: unknown };
    const request = generationRequestSchema.parse(payload.request);
    const stages = await readGenerationStages(options.jobId);

    async function stage<T>(name: keyof typeof progressByStage, create: () => Promise<T> | T): Promise<T> {
      if (stages.has(name)) return stages.get(name) as T;
      const value = await create();
      await checkpointGenerationJob({ workerId, jobId: options.jobId, runVersion: activeLease.run_version, stage: name, progress: progressByStage[name], payload: value });
      stages.set(name, value);
      return value;
    }

    const evidence = evidenceIRSchema.parse(await stage("evidence", () => buildInputTraceability(request).evidence));
    const requirements = requirementIRSchema.parse(await stage("requirements", () => buildInputTraceability(request).requirements));
    const traceability = traceabilityBundleSchema.parse({
      schemaVersion: TRACEABILITY_BUNDLE_VERSION,
      evidence: { ...evidence, schemaVersion: EVIDENCE_IR_VERSION },
      requirements: { ...requirements, schemaVersion: REQUIREMENT_IR_VERSION },
    });
    const contextPack = contextPackSchema.parse(await stage("context", () => compileContextPack({ task: "architecture-synthesis", blocks: contextBlocksFromTraceability(traceability) })));
    const proposals = rulesStageSchema.parse(await stage("rules", () => ({
      patterns: matchArchitecturePatterns(request).map((match) => ({
        patternId: match.pattern.id,
        score: match.score,
        matchedTerms: match.matchedTerms,
        explicit: match.explicit,
        conflicts: match.conflicts,
      })),
      rules: evaluateArchitectureRules({ request, traceability }),
    })));
    const synthesis = await stage("synthesis", async () => {
      if (!candidates.length) {
        return {
          ir: buildArchitectureIR(request),
          meta: { gatewayVersion: AI_GATEWAY_VERSION, requestId: options.jobId, task: "architecture-synthesis", provider: "deterministic", model: "buildrax-compiler-v1", durationMs: 0, attempts: 1, successfulCalls: 0, repairCalls: 0, usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedCostUsd: 0 } },
        };
      }
      const dailyLimit = Number(process.env.AI_MAX_DAILY_PROVIDER_CALLS ?? 200);
      if (!Number.isInteger(dailyLimit) || dailyLimit < 1 || dailyLimit > 100_000) throw new AIGatewayConfigurationError("Provider budget is misconfigured.");
      const admit = (provider: string, costUnits: number) => assertSharedRateScopes([`provider:${provider}:daily`], { limit: dailyLimit, costUnits, costLimit: dailyLimit, windowSeconds: 86400 });
      const ranked = await rankGenerationModels(candidates, request, () => admit("typesafe", 1));
      const { ResponsesArchitectureProvider } = await import("@/lib/ai/openai-provider");
      const signal = AbortSignal.timeout(43_000);

      async function synthesize(config: (typeof candidates)[number]["config"]) {
        const { id: provider, model: providerModel } = config;
        const cacheVersion = ["model-routing-v1", provider, providerModel, AI_GATEWAY_VERSION, ARCHITECTURE_PROMPT_VERSION, ARCHITECTURE_COMPILER_VERSION, SEMANTIC_CATALOG_VERSION].join(":");
        const cached = await readCachedSynthesis(options.jobId, options.subjectKey, cacheVersion);
        if (cached) {
          try {
            return {
              ir: validateGeneratedIR(cached).ir, cacheVersion, cacheHit: true,
              meta: { gatewayVersion: AI_GATEWAY_VERSION, requestId: options.jobId, task: "architecture-synthesis", provider, model: providerModel, durationMs: 0, attempts: 0, successfulCalls: 0, repairCalls: 0, usage: { inputTokens: 0, outputTokens: 0, totalTokens: 0, estimatedCostUsd: 0 } },
            };
          } catch { /* An invalid cache entry is treated as a miss. */ }
        }
        // Reserve synthesis, one repair, and any billable moderation calls.
        const reservedCalls = provider === "openai" ? 2 : 5;
        if (dailyLimit < reservedCalls) throw new AIGatewayConfigurationError("Provider budget is misconfigured.");
        const result = await runArchitectureSynthesis(request, {
          requestId: options.jobId, signal, timeoutMs: model === "auto" && groqFallback() && provider === "openrouter" ? 24_000 : 38_000,
          provider: new ResponsesArchitectureProvider(config),
          admitLiveProvider: () => admit(provider, reservedCalls).then(() => undefined),
        });
        return { ir: result.data.ir, meta: result.meta, cacheVersion, cacheHit: false };
      }

      try { return await synthesize(ranked[0].config); }
      catch (error) {
        const status = error && typeof error === "object" && "status" in error ? error.status : undefined;
        // Explicit model selections and content blocks never switch providers.
        const fallback = model === "auto" && ranked[0].config.id === "openrouter" && groqFallback();
        if (fallback && !signal.aborted && !(error instanceof HttpError) &&
          ["provider_timeout","provider_rate_limited","model_unavailable","invalid_model_output","semantic_validation_failed","provider_failure"].includes(classifyAIError(error))) {
          return synthesize(fallback);
        }
        if (!ranked[1] || signal.aborted || typeof status !== "number" || ![404, 429, 500, 502, 503, 529].includes(status)) throw error;
        return synthesize(ranked[1].config);
      }
    });
    const parsedSynthesis = synthesisStageSchema.parse(synthesis);
    const ir = parsedSynthesis.ir;
    const validation = generationValidationSchema.parse(await stage("validation", () => validateArchitectureIR(ir)));
    if (!validation.valid) throw new HttpError(422, "Generated Architecture IR did not pass validation.");
    const layout = layoutStageSchema.parse(await stage("layout", async () => {
      const diagram = compileArchitectureIR(ir);
      const presentation = presentationFromDiagram(diagram);
      const artifact = await createArchitectureSnapshot({ diagramId: diagram.id, diagramVersion: 1, irVersion: 1, ir, traceability, presentation, createdAt: diagram.createdAt, updatedAt: diagram.updatedAt });
      const generationReceipt = createGenerationReceipt({ requestId: options.jobId, irChecksum: artifact.checksums.ir, diagramChecksum: artifact.checksums.diagram });
      return { artifact: { ir, traceability, presentation, diagram: artifact.materializedDiagram, checksums: artifact.checksums, generationReceipt } };
    }));
    const result = generationResultSchema.parse({
      artifact: layout.artifact,
      validation,
      proposals,
      summary: {
        facts: traceability.requirements.items.filter((item) => item.state === "stated").map((item) => item.statement).slice(0, 8),
        assumptions: ir.assumptions.map((item) => item.text).slice(0, 8),
        unknowns: traceability.requirements.items.filter((item) => item.state === "unknown" && item.question).map((item) => item.question!).slice(0, 8),
      },
      context: { omitted: contextPack.omitted, budget: contextPack.budget },
      meta: parsedSynthesis.meta,
    });
    await completeGenerationJob({ workerId, jobId: options.jobId, runVersion: activeLease.run_version, result });
    return readGenerationJob(options.jobId, options.subjectKey);
  } catch (error) {
    const message = error instanceof HttpError || error instanceof AIContentBlockedError ? error.message : "Generation could not be completed. Try again or start from a template.";
    await failGenerationJob({ workerId, jobId: options.jobId, runVersion: activeLease.run_version, errorClass: classifyAIError(error), message });
    throw error;
  }
}
