import { listDrafts } from "@/lib/storage/drafts";

export type ProjectOption = { id: string; name: string };

export async function loadProjectDestinations(knownProjects?: ProjectOption[]) {
  const [local, cloud] = await Promise.all([
    listDrafts().catch(() => []),
    knownProjects ? Promise.resolve({ projects: knownProjects, guest: false }) : fetch("/api/v1/projects", { cache: "no-store" }).then(async (response) => ({
      projects: response.ok ? (await response.json()).projects as ProjectOption[] : [],
      guest: response.status === 401,
    })).catch(() => ({ projects: [], guest: false })),
  ]);
  return { ...cloud, drafts: local.filter((item) => item.status === "ready").map(({ id, diagram }) => ({ id, name: diagram.title })) };
}
