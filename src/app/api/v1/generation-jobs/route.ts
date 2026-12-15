import { NextResponse } from "next/server";
import { apiError, inputValidationError, readJson } from "@/lib/server/http";
import { resolveRequestIdentity } from "@/lib/server/request-identity";
import { createGenerationJobSchema } from "@/lib/generation-jobs/schema";
import { createGenerationJob } from "@/lib/generation-jobs/store";
import { generationModeFor } from "@/lib/generation-jobs/policy";

export async function POST(request: Request) {
  try {
    const raw = await readJson(request, 76_000);
    const parsed = createGenerationJobSchema.safeParse(raw);
    if (!parsed.success) return inputValidationError(parsed.error);
    const identity = await resolveRequestIdentity(request);
    const { idempotencyKey, request: generationRequest, mode: requestedMode, model } = parsed.data;
    const mode = generationModeFor(identity, requestedMode, generationRequest.templateId, model);
    const job = await createGenerationJob({ identity, idempotencyKey, request: generationRequest, mode, requestedMode, model });
    return NextResponse.json({ job: { id: job.job_id, status: job.job_status, stage: "accepted", progress: job.job_progress } }, {
      status: job.job_status === "completed" ? 200 : 202,
      headers: { "cache-control": "no-store", location: `/api/v1/generation-jobs/${job.job_id}` },
    });
  } catch (error) { return apiError(error); }
}
