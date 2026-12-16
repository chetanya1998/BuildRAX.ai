import { localGuestEnabled } from "@/lib/ai/local-guest";
import { freeGeneration } from "@/lib/generation-jobs/free-generation";

// Local experiments never enter the production job queue or reserve workspace credits.
export async function POST(request: Request) {
  const host = request.headers.get("host");
  if (!localGuestEnabled(host) || request.headers.get("origin") !== "http://" + host)
    return new Response(null, { status: 404 });
  return freeGeneration(request, "local");
}
