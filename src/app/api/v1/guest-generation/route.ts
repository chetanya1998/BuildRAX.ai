import { pollGuest } from "@/lib/generation-jobs/guest-queue";
import { hostedGuestEnabled } from "@/lib/generation-jobs/policy";
import { freeGeneration } from "@/lib/generation-jobs/free-generation";
import { readGuestCredits } from "@/lib/server/guest-credits";
import { apiError } from "@/lib/server/http";

export const maxDuration = 60;

export async function GET(request: Request) {
  if (!hostedGuestEnabled()) return new Response(null, {status:404});
  try {
    const job=new URL(request.url).searchParams.get("job");
    if(job) return await pollGuest(request,job);
    return Response.json(await readGuestCredits(request), {headers:{"cache-control":"private, no-store"}});
  } catch (error) { return apiError(error); }
}

export async function POST(request: Request) {
  if (!hostedGuestEnabled()) return new Response(null, {status:404});
  if (request.headers.get("origin") !== "https://" + request.headers.get("host"))
    return new Response(null, {status:403});
  return freeGeneration(request, "hosted");
}
