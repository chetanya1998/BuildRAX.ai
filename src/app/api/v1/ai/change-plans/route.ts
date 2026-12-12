import { NextResponse } from "next/server";
import { diagramSchema } from "@/lib/domain/schema";
import { runChangePlanning } from "@/lib/ai/gateway";
import { apiError, HttpError, readJson } from "@/lib/server/http";
import { assertSharedRateLimit } from "@/lib/server/rate-limit";
import { liveGenerationConfig } from "@/lib/generation-jobs/policy";
import { accountUsage, admitEditCredit, refundEditCredit } from "@/lib/billing/usage";
import { AIContentBlockedError } from "@/lib/ai/errors";
import { z } from "zod";

const requestSchema = z.object({
  diagram: diagramSchema, command: z.string().trim().min(4).max(1000), requestId: z.string().uuid().optional(),
  history: z.array(z.string().max(1000)).max(4).optional(),
}).strict();

export const maxDuration = 30;

export async function POST(request: Request) {
  let charged: { userId: string; requestId: string } | undefined;
  try {
    const input = requestSchema.parse(await readJson(request));
    const live = liveGenerationConfig();
    const { identity } = await assertSharedRateLimit(request, "change-plan", { limit: 12, windowSeconds: 600, costUnits: live && live.id !== "openai" ? 3 : Number(Boolean(live)), provider: live?.id });
    if (!live) {
      const result = await runChangePlanning({ diagram: input.diagram, command: input.command }, { signal: request.signal });
      return NextResponse.json({ plan: result.data, meta: result.meta, reply: "Here’s a basic rules-based suggestion. Live AI is unavailable." });
    }
    if (!identity.userId) throw new HttpError(401, "Sign in to use AI canvas editing.");
    const requestId = input.requestId ?? crypto.randomUUID();
    await admitEditCredit(identity.userId, requestId);
    charged = { userId: identity.userId, requestId };
    const { ResponsesArchitectureProvider } = await import("@/lib/ai/openai-provider");
    const result = await new ResponsesArchitectureProvider(live).proposeEdit(input.diagram, input.command, input.history ?? [], AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]));
    const usage = await accountUsage(identity.userId).catch(() => null);
    return NextResponse.json({ ...result, usage }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    if (charged) {
      await refundEditCredit(charged.userId, charged.requestId).catch(() => console.error("BuildRAX credit refund was unavailable."));
      if (!(error instanceof HttpError)) {
        return apiError(new HttpError(error instanceof AIContentBlockedError ? 422 : 502, error instanceof AIContentBlockedError ? error.message : "An AI proposal could not be prepared. Try a smaller change."));
      }
    }
    return apiError(error);
  }
}
