export type RepositoryHost = "github" | "gitlab" | "bitbucket";
export type RepositoryLocation = { host: RepositoryHost; name: string; url: string; ref?: string; folder?: string };
export type RepositoryEntry = { path: string; size?: number };
export type RepositoryFile = { path: string; text: string };
export type RepositorySource = { name: string; location?: RepositoryLocation; revision?: string; entries: RepositoryEntry[]; files: RepositoryFile[]; partial?: boolean };
export const repositoryImportId = "repository-import";

const hosts = { "github.com": "github", "gitlab.com": "gitlab", "bitbucket.org": "bitbucket" } as const;
const segment = /^[a-zA-Z0-9_.-]+$/;
const safeSegment = (part: string) => segment.test(part) && part !== "." && part !== "..";

export function parseRepositoryLocation(input: string, revision?: string): RepositoryLocation {
  const invalid = () => new Error("Enter a public GitHub, GitLab.com, or Bitbucket Cloud repository URL, or choose a source folder.");
  let url: URL;
  let parts: string[];
  try {
    url = new URL(input.trim());
    parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch { throw invalid(); }
  const hostname = url.hostname.replace(/^www\./, "") as keyof typeof hosts;
  if (!Object.hasOwn(hosts, hostname)) throw invalid();
  const host = hosts[hostname];
  if (!host || url.protocol !== "https:" || url.username || url.password || url.port) throw invalid();
  const delimiter = host === "gitlab" ? parts.indexOf("-") : parts.length > 2 ? 2 : -1;
  const nameParts = delimiter === -1 ? parts : parts.slice(0, delimiter);
  if (nameParts.length < 2 || !nameParts.every(safeSegment)) throw invalid();
  const name = nameParts.join("/").replace(/\.git$/, "");
  if (!name.split("/").every(safeSegment)) throw invalid();
  const view = delimiter === -1 ? undefined : parts[delimiter + Number(host === "gitlab")];
  const tail = delimiter === -1 ? [] : parts.slice(delimiter + 1 + Number(host === "gitlab"));
  if (view && !(host === "bitbucket" ? view === "src" : view === "tree" || view === "blob")) throw invalid();
  const ref = revision?.trim() || tail[0];
  if (ref && (ref.length > 180 || !ref.split("/").every(safeSegment))) throw new Error("Enter a valid branch, tag, or commit.");
  const folder = !revision?.trim() && (view === "tree" || (host === "bitbucket" && view === "src" && !/\.[a-z0-9]+$/i.test(tail.at(-1) ?? ""))) ? tail.slice(1).join("/") : "";
  if (folder && (!folder.split("/").every(safeSegment) || folder.length > 320 || tail.length > 13)) throw invalid();
  return { host, name, url: `https://${hostname}/${name}`, ref, folder: folder || undefined };
}

export function repositoryFileUrl(location: RepositoryLocation | undefined, revision: string | undefined, path: string) {
  if (!location || !revision) return undefined;
  const route = location.host === "bitbucket" ? "/src/" : location.host === "gitlab" ? "/-/blob/" : "/blob/";
  return location.url + route + encodeURIComponent(revision) + "/" + encodeRepositoryPath(path);
}

export const encodeRepositoryPath = (path: string) => path.split("/").map(encodeURIComponent).join("/");
export const maxRepositoryFileBytes = 96_000;
export const maxRepositoryPaths = 24_000;
const maxScannedFiles = 72;

export function repositoryPathAllowed(path: string) {
  return path.length <= 320 && /^[a-zA-Z0-9_@().+\-/[\] ]+$/.test(path)
    && path.split("/").every((part) => part && part !== "." && part !== ".." && !/^(?:\.env(?:\.|$)|\.git$|\.next$|node_modules$|vendor$|dist$|build$|coverage$|target$|fixtures?$|__tests__|__snapshots__|secrets?$|credentials?$|tests?$|examples?$)/i.test(part))
    && !/(?:^|[./_-])(?:secret|credentials?|private[-_]?key|\.npmrc|\.pypirc)(?:[./_-]|$)/i.test(path)
    && !/\.(?:pem|key|p12|pfx|crt|jks)$/i.test(path);
}

export const manifests = /(?:^|\/)(?:package\.json|pyproject\.toml|requirements\.txt|go\.mod|Cargo\.toml|pom\.xml|build\.gradle(?:\.kts)?|Gemfile|composer\.json|[^/]+\.csproj)$/i;
const deployment = /(?:^|\/)(?:Dockerfile(?:\.[\w-]+)?|(?:docker-)?compose(?:\.[\w-]+)?\.ya?ml|netlify\.toml|vercel\.json|serverless\.ya?ml|.+\.tf)$/i;
const source = /\.(?:[mc]?[jt]sx?|py|go|rs|java|kt|cs|rb|php|vue|svelte|proto|prisma|sql)$/i;
function priority(path: string) {
  const incidental = /^(?:scripts|tools|website\/public)\//i.test(path);
  if (!incidental && (manifests.test(path) || deployment.test(path))) return 0;
  if (!incidental && /(?:^|\/)(?:api|routes?|migrations?|workers?|queues?|controllers?|cmd)\/|(?:^|\/)(?:main|app|server|index|urls|router|worker|schema|client|page|layout)\.[^.]+$/i.test(path)) return 1;
  return incidental ? 3 : 2;
}

export function selectRepositorySources(entries: RepositoryEntry[]) {
  return entries.filter(({ path, size }) => repositoryPathAllowed(path) && (size === undefined || size <= maxRepositoryFileBytes)
    && (source.test(path) || manifests.test(path) || deployment.test(path)) && !/\.min\.[cm]?js$|\.(?:spec|test)\.[^.]+$|(?:^|\/)test_[^/]+$/i.test(path))
    .sort((a, b) => priority(a.path) - priority(b.path) || a.path.split("/").length - b.path.split("/").length || a.path.localeCompare(b.path));
}

export function repositoryImports(text: string) {
  const pattern = /(?:\bfrom\s+|\bimport\s*\(?\s*|\brequire\s*\(\s*)["']([@./a-zA-Z0-9_-]{1,150})["']/g;
  return [...new Set(Array.from(text.matchAll(pattern), ([, path]) => path))];
}

export function resolveRepositoryImport(from: string, request: string, hasFile: (path: string) => boolean) {
  if (!request.startsWith(".")) return undefined;
  const parts = from.split("/").slice(0, -1);
  for (const part of request.split("/")) {
    if (part === "..") {
      if (!parts.length) return undefined;
      parts.pop();
    } else if (part !== ".") parts.push(part);
  }
  const path = parts.join("/");
  const sourcePath = path.replace(/\.(?:mjs|cjs|jsx?)$/, "");
  return [path, ...[".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", "/index.ts", "/index.js"].map((suffix) => sourcePath + suffix)].find(hasFile);
}

// Follow references from the initial sample before filling the rest of the budget.
export async function readRepositorySample(entries: RepositoryEntry[], readFile: (path: string) => Promise<string>, signal: AbortSignal) {
  const ordered = selectRepositorySources(entries).map(({ path }) => path);
  const readme = entries.filter(({path,size}) => repositoryPathAllowed(path) && /(?:^|\/)readme\.md$/i.test(path)
    && (size === undefined || size <= maxRepositoryFileBytes)).sort((a,b)=>a.path.split("/").length-b.path.split("/").length)[0];
  if (readme && ordered.length) ordered.unshift(readme.path);
  const candidates = new Set(ordered);
  const visited = new Set<string>();
  let referenced: string[] = [];
  let offset = 0;
  const files: RepositoryFile[] = [];
  while (offset < ordered.length && !signal.aborted && visited.size < maxScannedFiles) {
    const batch: string[] = [];
    while (batch.length < 10 && visited.size < maxScannedFiles) {
      const path = (visited.size >= 20 ? referenced.shift() : undefined) ?? ordered[offset++];
      if (!path) break;
      if (!visited.has(path)) { visited.add(path); batch.push(path); }
    }
    if (!batch.length) break;
    const results = await Promise.allSettled(batch.map(async (path) => ({ path, text: await readFile(path) })));
    const read = results.flatMap((result) => result.status === "fulfilled" && !result.value.text.includes("\0") ? [result.value] : []);
    files.push(...read);
    const links = read.filter(file => file.path !== readme?.path).flatMap(({ path, text }) => repositoryImports(text).slice(0, 30).flatMap((ref) => {
      const target = resolveRepositoryImport(path, ref, candidates.has.bind(candidates));
      return target && !visited.has(target) ? [target] : [];
    }));
    referenced = [...new Set([...referenced, ...links])].slice(0, 100);
  }
  return { files, partial: files.length < candidates.size };
}
