import { z } from "zod";
import { analyzeRepository } from "@/lib/repository-import/analyze";
import { loadPublicRepository } from "@/lib/repository-import/remote";
import { parseRepositoryLocation } from "@/lib/repository-import/source";
import { apiError, HttpError, readJson } from "@/lib/server/http";
import { assertSharedRateLimit } from "@/lib/server/rate-limit";

const inputSchema = z.object({ url: z.string().trim().min(1).max(1_000), revision: z.string().trim().max(180).optional() }).strict();
export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const result = inputSchema.safeParse(await readJson(request, 4_096));
    if (!result.success) throw new HttpError(400, "Enter a repository URL and an optional branch, tag, or commit.");
    let location: ReturnType<typeof parseRepositoryLocation>;
    try { location = parseRepositoryLocation(result.data.url, result.data.revision); }
    catch (error) { throw new HttpError(400, error instanceof Error ? error.message : "The repository URL could not be read."); }
    await assertSharedRateLimit(request, "repository-import", { limit: 6, windowSeconds: 600 });
    const source = await loadPublicRepository(location, request.signal);
    return Response.json(analyzeRepository(source), { headers: { "cache-control": "no-store" } });
  } catch (error) { return apiError(error); }
}
