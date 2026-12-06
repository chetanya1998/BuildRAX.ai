import { persistArchitectureProject } from "@/app/api/v1/guest-migrations/route";
import { listPersistedProjects } from "@/lib/supabase/projects";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { apiError, HttpError } from "@/lib/server/http";

export async function GET() {
  try {
    const client = await createSupabaseServerClient();
    const user = (await client?.auth.getUser())?.data.user;
    if (!user || user.is_anonymous) throw new HttpError(401, "Sign in to see your projects.");
    const projects = await listPersistedProjects(true);
    return Response.json({ projects: projects.map(({ id, name }) => ({ id, name })) }, { headers: { "cache-control": "private, no-store" } });
  } catch (error) { return apiError(error); }
}

/** Creates a first-class workspace project for an already authenticated user. */
export async function POST(request: Request) {
  return persistArchitectureProject(request, "project");
}
