import "server-only";

import { HttpError } from "@/lib/server/http";
import { encodeRepositoryPath, maxRepositoryFileBytes, maxRepositoryPaths, readRepositorySample, repositoryPathAllowed, type RepositoryEntry, type RepositoryLocation, type RepositorySource } from "./source";

async function read(url: string, limit: number, signal: AbortSignal, accept: string) {
  let response: Response;
  try {
    response = await fetch(url, { headers: { accept, "user-agent": "BuildRAX" }, redirect: "error", cache: "no-store", signal });
  } catch { throw new HttpError(502, "The repository host could not be reached. Try again or import a source folder."); }
  if (response.status === 429 || (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0")) throw new HttpError(429, "The repository host reached its request limit. Try again later or import a source folder.");
  if (response.status === 403 || response.status === 404 || response.status === 401) throw new HttpError(404, "The repository or revision could not be read. Check the public URL and branch, or import a source folder.");
  if (response.status === 409) throw new HttpError(422, "This repository does not have any source commits to import.");
  if (!response.ok || !response.body) throw new HttpError(502, "The repository host could not return the source.");
  if (Number(response.headers.get("content-length")) > limit) {
    await response.body.cancel().catch(() => undefined);
    throw new HttpError(413, "This repository response is too large. Use a folder link or import a source folder.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return { text: text + decoder.decode(), headers: response.headers };
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => undefined);
        throw new HttpError(413, "This repository response is too large. Use a folder link or import a source folder.");
      }
      text += decoder.decode(value, { stream: true });
    }
  } finally { reader.releaseLock(); }
}

async function json<T>(url: string, signal: AbortSignal, limit = 160_000) {
  const result = await read(url, limit, signal, "application/json");
  try { return { data: JSON.parse(result.text) as T, headers: result.headers }; }
  catch { throw new HttpError(502, "The repository host returned unreadable metadata."); }
}

function commitHash(hash: string | undefined) {
  if (!hash || !/^[a-f0-9]{40,64}$/i.test(hash)) throw new HttpError(502, "The repository host did not resolve a commit for this branch.");
  return hash;
}

type TreeSnapshot = { revision: string; entries: RepositoryEntry[]; partial?: boolean; raw: (path: string) => string };

async function github(location: RepositoryLocation, signal: AbortSignal): Promise<TreeSnapshot> {
  const repository = `https://api.github.com/repos/${location.name}`;
  const { data: details } = await json<{ private: boolean; default_branch: string }>(repository, signal);
  if (details.private !== false) throw new HttpError(404, "Choose a public repository URL, or import a source folder.");
  const { data: commit } = await json<{ sha: string; commit: { tree: { sha: string } } }>(`${repository}/commits/${encodeURIComponent(location.ref ?? details.default_branch)}`, signal, 3_000_000);
  const revision = commitHash(commit.sha);
  let tree = commitHash(commit.commit?.tree?.sha);
  for (const directory of location.folder?.split("/") ?? []) {
    const { data } = await json<{ tree: { path: string; type: string; sha: string }[] }>(`${repository}/git/trees/${tree}`, signal, 3_000_000);
    const target = data.tree.find((item) => item.path === directory && item.type === "tree");
    if (!target) throw new HttpError(404, "The selected folder could not be found in this revision.");
    tree = commitHash(target.sha);
  }
  const { data } = await json<{ tree: { path: string; type: string; size?: number; mode: string }[]; truncated?: boolean }>(`${repository}/git/trees/${tree}?recursive=1`, signal, 6_000_000);
  const prefix = location.folder ? `${location.folder}/` : "";
  const entries = data.tree.filter(({ type, mode }) => type === "blob" && mode !== "120000").map(({ path, size }) => ({ path: prefix + path, size }));
  return { revision, entries, partial: data.truncated, raw: (path) => `https://raw.githubusercontent.com/${location.name}/${revision}/${encodeRepositoryPath(path)}` };
}

async function gitlab(location: RepositoryLocation, signal: AbortSignal): Promise<TreeSnapshot> {
  const repository = `https://gitlab.com/api/v4/projects/${encodeURIComponent(location.name)}`;
  const { data: details } = await json<{ visibility: string; default_branch: string }>(repository, signal);
  if (details.visibility !== "public") throw new HttpError(404, "Choose a public repository URL, or import a source folder.");
  const { data: commit } = await json<{ id: string }>(`${repository}/repository/commits/${encodeURIComponent(location.ref ?? details.default_branch)}`, signal);
  const revision = commitHash(commit.id);
  const entries: RepositoryEntry[] = [];
  let more = true;
  for (let page = 1; more && page <= 8; page++) {
    const query = new URLSearchParams({ ref: revision, recursive: "true", per_page: "100", page: String(page) });
    if (location.folder) query.set("path", location.folder);
    const { data, headers } = await json<{ path: string; type: string; mode: string }[]>(`${repository}/repository/tree?${query}`, signal, 500_000);
    for (const { path, type, mode } of data) if (type === "blob" && mode !== "120000") entries.push({ path });
    more = headers.has("x-next-page") ? Boolean(headers.get("x-next-page")) : data.length === 100;
  }
  return { revision, entries, partial: more, raw: (path) => `${repository}/repository/files/${encodeURIComponent(path)}/raw?ref=${revision}` };
}

async function bitbucket(location: RepositoryLocation, signal: AbortSignal): Promise<TreeSnapshot> {
  const repository = `https://api.bitbucket.org/2.0/repositories/${location.name}`;
  const { data: details } = await json<{ is_private: boolean; mainbranch: { name: string } | null }>(repository, signal);
  if (details.is_private !== false || !details.mainbranch?.name) throw new HttpError(404, "Choose a public repository with source commits, or import a source folder.");
  const { data: commit } = await json<{ hash: string }>(`${repository}/commit/${encodeURIComponent(location.ref ?? details.mainbranch.name)}`, signal);
  const revision = commitHash(commit.hash);
  const root = `${repository}/src/${revision}/`;
  const directory = root + (location.folder ? `${encodeRepositoryPath(location.folder)}/` : "");
  const entries: RepositoryEntry[] = [];
  let next: string | undefined = `${directory}?max_depth=12&pagelen=100`;
  let nested = false;
  type Directory = { next?: string; values: { path: string; size?: number; type: string; attributes?: string[] }[] };
  for (let page = 0; next && page < 8; page++) {
    const data: Directory = (await json<Directory>(next, signal, 1_000_000)).data;
    for (const { path, size, type, attributes } of data.values) {
      if (type === "commit_file" && !attributes?.includes("link") && !attributes?.includes("subrepository")) entries.push({ path, size });
      if (type === "commit_directory" && path.split("/").length >= 11) nested = true;
    }
    const cursor: URL | undefined = data.next ? new URL(data.next) : undefined;
    if (cursor && (cursor.origin + cursor.pathname !== directory || cursor.username || cursor.password)) { nested = true; break; }
    next = cursor?.href;
  }
  return { revision, entries, partial: Boolean(next) || nested, raw: (path) => root + encodeRepositoryPath(path) };
}

const providers = { github, gitlab, bitbucket };

export async function loadPublicRepository(location: RepositoryLocation, requestSignal: AbortSignal): Promise<RepositorySource> {
  const signal = AbortSignal.any([requestSignal, AbortSignal.timeout(24_000)]);
  const snapshot = await providers[location.host](location, signal);
  const entries = snapshot.entries.filter(({ path }) => repositoryPathAllowed(path)).slice(0, maxRepositoryPaths);
  const { files, partial } = await readRepositorySample(entries, async (path) => (await read(snapshot.raw(path), maxRepositoryFileBytes, signal, "text/plain")).text, signal);
  if (!files.some(file => !/\.md$/i.test(file.path))) throw new HttpError(422, "No supported source files could be read. Choose a different folder or import the source locally.");
  return { name: location.name, location, revision: snapshot.revision, entries, files, partial: snapshot.partial || snapshot.entries.length > maxRepositoryPaths || partial };
}
