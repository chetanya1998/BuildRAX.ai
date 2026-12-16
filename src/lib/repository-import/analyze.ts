import { repositoryReview } from "./review";
import { repositoryArchitecture } from "./features";
import { validateConnection } from "@/lib/domain/compatibility";
import { createConnector, createDiagram, createNode } from "@/lib/domain/factory";
import { diagramSchema, type ArchitectureNode, type Connector } from "@/lib/domain/schema";
import { documented, inferred } from "@/lib/reference-design/implementations";
import { manifests, repositoryFileUrl, repositoryImports, resolveRepositoryImport, type RepositoryFile, type RepositorySource } from "./source";

type Role = {
  node: ArchitectureNode;
  files: Set<string>;
  routes: Set<string>;
  lane: number;
};

const routesInCode = /(?:\b(?:app|router|server)\.(?:get|post|put|patch|delete|use)|@(?:app|router|blueprint)\.(?:get|post|put|patch|delete|route)|\b(?:path|HandleFunc|Handle))\s*\(\s*["'`]([/a-zA-Z0-9_:.{}-]{1,120})["'`]/g;
const requestsInCode = /\b(?:fetch|axios(?:\.(?:get|post|put|patch|delete))?)\s*\(\s*["'`]([/a-zA-Z0-9_:.{}-]{1,120})["'`]/g;
const webFile = /(?:^|\/)(?:page|layout)\.[jt]sx?$|\.(?:tsx|vue|svelte)$/i;
const workerFile = /(?:^|\/)(?:workers?|jobs|consumers?)(?:\/|\.[a-z]+$)/i;
const apiFile = /(?:^|\/)(?:api|routes?|controllers?)(?:\/|\.[a-z]+$)|(?:^|\/)route\.[jt]sx?$/i;
const serverCode = /\b(?:createServer|ListenAndServe|serve_forever|FastAPI|Express|fastify|Flask)\s*\(|\b(?:app|server)\.listen\s*\(/;
const entryFile = /(?:^|\/)(?:cli|main|index|server)\.[^.]+$/;
const infrastructure = /(?:^|\/)(?:Dockerfile(?:\.[\w-]+)?|(?:docker-)?compose(?:\.[\w-]+)?\.ya?ml|netlify\.toml|vercel\.json|serverless\.ya?ml|.+\.tf)$/i;

const dependencies = [
  { id: "postgres", type: "relational-database", label: "PostgreSQL", relation: "database-read-write", pattern: /\b(?:pg|npgsql|postgres|psycopg2?|asyncpg|node-postgres|pgx)\b/i },
  { id: "sqlite", type: "relational-database", label: "SQLite", relation: "database-read-write", pattern: /\b(?:better-sqlite3|sqlite3|rusqlite)\b/i },
  { id: "mysql", type: "relational-database", label: "MySQL", relation: "database-read-write", pattern: /\b(?:mysql2?|pymysql)\b/i },
  { id: "mongo", type: "document-database", label: "MongoDB", relation: "database-read-write", pattern: /\b(?:mongodb|mongoose|pymongo)\b/i },
  { id: "redis", type: "cache", label: "Redis", relation: "cache", pattern: /\b(?:redis|ioredis|valkey)\b/i },
  { id: "queue", type: "queue", label: "Job queue", relation: "async-message", pattern: /\b(?:bullmq|amqplib|celery|rabbitmq|client-sqs)\b/i },
  { id: "events", type: "event-stream", label: "Kafka", relation: "event-stream", pattern: /\b(?:kafka|kafkajs|confluent-kafka)\b/i },
  { id: "objects", type: "object-storage", label: "Object storage", relation: "object-transfer", pattern: /\b(?:client-s3|google-cloud-storage|minio)\b/i },
  { id: "model", type: "hosted-llm", label: "Model API", relation: "model-inference", pattern: /\b(?:openai|anthropic|generative-ai)\b/i },
] as const;

const nameText = (value: string, limit: number) => value.replace(/[<>\u0000-\u001f\u007f]/g, " ").trim().slice(0, limit);
const folderOf = (path: string) => path.split("/").slice(0, -1).join("/");
const markdownFile = (source: RepositorySource, path: string) => {
  const label = path.replaceAll("[", "［").replaceAll("]", "］");
  const url = repositoryFileUrl(source.location, source.revision, path)?.replaceAll("(", "%28").replaceAll(")", "%29");
  return url ? `[${label}](${url})` : `\`${path}\``;
};

function fileRoutes(file: RepositoryFile) {
  const result = Array.from(file.text.matchAll(routesInCode), ([, path]) => path.startsWith("/") ? path : `/${path}`);
  const next = file.path.match(/(?:^|\/)(?:app|pages)\/(api\/[^.]+)\.[jt]sx?$/)?.[1];
  if (next) result.push(`/${next.replace(/\/(?:route|index)$/, "").replace(/\([^)]+\)\//g, "")}`);
  return [...new Set(result)].slice(0, 16);
}

function readManifest(file: RepositoryFile) {
  if (!file.path.endsWith("package.json")) return undefined;
  try {
    const item = JSON.parse(file.text) as { name?: unknown; bin?: unknown; dependencies?: unknown; devDependencies?: unknown };
    if (!item || typeof item !== "object") return undefined;
    return { name: typeof item.name === "string" ? item.name : undefined, cli: Boolean(item.bin), packages: [...Object.keys(item.dependencies ?? {}), ...Object.keys(item.devDependencies ?? {})] };
  } catch { return undefined; }
}

function moduleSection(path: string, root: string) {
  const relative = root ? path.slice(root.length + 1) : path;
  const parts = folderOf(relative).split("/").filter(Boolean);
  const area = parts[0] === "src" && parts[1] ? parts.slice(0, 2) : parts.slice(0, 1);
  return [root, ...area].filter(Boolean).join("/");
}

function matchesRoute(route: string, request: string) {
  if (route === request) return true;
  const pattern = route.split("/");
  const segments = request.split("/");
  return pattern.length === segments.length && pattern.every((part, index) => part === segments[index] || (segments[index] && /^(?:\[[\w-]+\]|:[\w-]+|\{[\w-]+\})$/.test(part)));
}

export function analyzeRepository(source: RepositorySource) {
  const title = nameText(source.name, 100) || "Imported repository";
  const files = source.files.filter(file => !/\.md$/i.test(file.path));
  if (!files.length) throw new Error("No supported source files were readable.");
  const shared = new Set<string>();
  for (const {path,text} of files) {
    if (!/^(?:docker-)?compose(?:\.[\w-]+)?\.ya?ml$/i.test(path)) continue;
    for (const [,image] of text.matchAll(/^\s*image:\s*["']?(redis|postgres)(?=[:@"'\s]|$)/gmi)) shared.add(image.toLowerCase());
  }
  const routeNames = new Map<string,string[]>();
  const roots = [...new Set(files.filter(({ path }) => manifests.test(path)).map(({ path }) => folderOf(path)))].sort((a, b) => b.length - a.length);
  const rootFor = (path: string) => roots.find((root) => root && path.startsWith(`${root}/`)) ?? path.match(/^(?:apps|packages|services|crates|cmd)\/[^/]+(?=\/)/i)?.[0] ?? "";
  const packages = new Map(files.filter(({ path }) => manifests.test(path)).map((file) => [folderOf(file.path), { file, info: readManifest(file) }]));
  const modules = new Map<string, Role>();
  const fileRoles = new Map<string, Role>();
  const namedPackages = new Map<string, Role>();
  const roles = new Map<string, Role>();
  const flows = new Map<string, { connector: Connector; path: string; inferred: boolean }>();

  function role(key: string, type: string, name: string, description: string, lane: number, path: string, technology = "", inferredRole = false) {
    let item = roles.get(key);
    if (!item) {
      if (roles.size >= 32) return undefined;
      const node = createNode(type, `repo-${roles.size + 1}`, nameText(name, 64), 0, 0);
      const url = repositoryFileUrl(source.location, source.revision, path);
      node.technology = technology;
      node.description = url && url.length < 400 ? `${description}\nSource: ${url}` : description;
      node.responsibilities = [inferredRole ? inferred : documented, nameText(`${description} ${url ? "" : `File ${path}`}`, 180), ...(technology ? [technology] : [])];
      node.metadata = { repositoryPath: path };
      item = { node, lane, files: new Set(), routes: new Set() };
      roles.set(key, item);
    }
    item.files.add(path);
    return item;
  }

  function link(from: Role | undefined, to: Role | undefined, type: Connector["type"], label: string, path: string, assumption = false) {
    if (!from || !to || !validateConnection(from.node, to.node, type).valid || flows.size >= 64) return;
    const key = `${from.node.id}:${to.node.id}:${type}`;
    const previous = flows.get(key);
    if (previous && (!previous.inferred || assumption)) return;
    const connector = createConnector(previous?.connector.id ?? `repo-flow-${flows.size + 1}`, from.node.id, to.node.id, type, nameText(label, 72));
    connector.style = assumption ? "dashed" : "solid";
    connector.authentication = "";
    connector.encryption = "";
    connector.retryPolicy = "";
    connector.protocol = "";
    connector.dataClassification = "unspecified";
    flows.set(key, { connector, path, inferred: assumption });
  }

  for (const file of files) {
    const root = rootFor(file.path);
    const prefix = root ? `${root.split("/").at(-1)} ` : "";
    const routes = fileRoutes(file);
    const methods = Array.from(file.text.matchAll(/\b(?:app|router|server)\.(get|post|put|patch|delete)\s*\(\s*["'`]([/a-zA-Z0-9_:.{}-]{1,100})["'`]/g),
      ([,method,path])=>method.toUpperCase()+" "+path);
    for (const [,route,verbs] of file.text.matchAll(/@(?:app|router|blueprint)\.route\(\s*["']([/\w:-]+)["'],\s*methods\s*=\s*\[([^\]]+)\]/g)) {
      for (const verb of verbs.match(/GET|POST|PUT|PATCH|DELETE/g) ?? []) methods.push(verb+" "+route);
    }
    routeNames.set(file.path,methods.length ? methods : routes);
    const service = file.path.match(/(?:^|\/)([\w-]+)\.service\.[jt]s$/)?.[1];
    const manifest = packages.get(root)?.info;
    let found: Role | undefined;
    if (manifest?.cli && (file.path === packages.get(root)?.file.path || /^(?:#![^\n]{0,80}\bnode\b)/.test(file.text) || /^src\/(?:main|cli)\.[cm]?[jt]s$/.test(root ? file.path.slice(root.length + 1) : file.path))) {
      found = role(`${root}:cli`, "cli-client", `${prefix}CLI`, "Command-line entry point declared by the package.", 0, file.path);
    } else if (service) {
      found = role(root+":service:"+service, "backend-service", prefix+service+" service", "Business logic module imported by application code.", 2, file.path);
    } else if (routes.length || apiFile.test(file.path) || serverCode.test(file.text)) {
      const feature = file.path.match(/(?:^|\/)(?:routes|controllers)\/(?:.*\/)?([\w-]+)(?:\.controller)?\.[jt]s$/)?.[1];
      const area = feature && feature !== "index" ? feature : "";
      found = role(root+":api"+(area ? ":"+area : ""), "backend-service", prefix+(area ? area+" " : "")+"API", "Routes or server entry points found in source.", 1, file.path, manifest?.packages.includes("next") ? "Next.js" : "");
      for (const path of routes) found?.routes.add(path);
    } else if (workerFile.test(file.path)) {
      found = role(`${root}:worker`, "background-worker", prefix.trim().toLowerCase()==="worker"?"Background worker":prefix+"worker", "Worker or job files found in source.", 2, file.path);
    } else if (webFile.test(file.path)) {
      found = role(`${root}:web`, "frontend-app", `${prefix}web interface`, "Pages or UI components found in source.", 0, file.path, manifest?.packages.includes("next") ? "Next.js" : "");
    } else if (/\.(?:prisma|sql)$/i.test(file.path) || /(?:^|\/)migrations?\//i.test(file.path)) {
      found = role(`${root}:schema`, "relational-database", `${prefix}data schema`, "Schema definitions or database migrations found in source.", 3, file.path);
    } else if (infrastructure.test(file.path)) {
      found = role(`${root}:deploy`, "container-service", `${prefix}deployment config`, "Deployment or infrastructure definitions found in source.", 3, file.path);
    } else {
      const section = moduleSection(file.path, root);
      const name = section.split("/").slice(-2).join("/");
      found = role(`${section}:module`, "backend-service", name ? `${name} modules` : "Source modules", "Source files grouped by package or directory.", 1, file.path);
    }
    if (!found) continue;
    fileRoles.set(file.path, found);
    if (!modules.has(root) || (entryFile.test(file.path) && found.lane <= 1)) modules.set(root, found);
  }
  for (const [root, { info }] of packages) {
    const item = modules.get(root);
    if (info?.name && item) namedPackages.set(info.name, item);
  }

  const routed = [...roles.values()].filter(({ routes }) => routes.size > 0);

  for (const file of files) {
    const from = fileRoles.get(file.path);
    if (!from) continue;
    const root = rootFor(file.path);
    for (const path of new Set(Array.from(file.text.matchAll(requestsInCode), ([, value]) => value).slice(0, 16))) {
      const candidates = routed.filter(({ routes }) => [...routes].some((entry) => matchesRoute(entry, path)));
      const local = candidates.find(({ files }) => rootFor([...files][0]) === root);
      if (local || candidates.length === 1) link(from, local ?? candidates[0], "http-rest", `Calls ${path}`, file.path, !local);
    }
    const imports = repositoryImports(file.text);
    for (const name of imports) {
      const relative = resolveRepositoryImport(file.path, name, (path) => fileRoles.has(path));
      const to = relative ? fileRoles.get(relative) : namedPackages.get(name);
      link(from, to, "control-plane", "Source import", file.path);
    }
    const manifest = readManifest(file);
    const localImports = /\.(?:py|go|rb|rs|java|kt|cs)$/i.test(file.path)
      ? file.text.split("\n").filter((line) => /^\s*(?:from |import |use |require |using |["'][a-z0-9.-]+\.[a-z]+\/)/i.test(line)).slice(0, 100) : [];
    const evidence = [...imports, ...localImports];
    const runtime = ["compute", "ai"].includes(from.node.category);
    if (!runtime) continue;
    const schema = roles.get(root+":schema");
    if(schema && /\bprisma\.\w+\.\w+\s*\(/.test(file.text)) link(from,schema,"database-read-write","Prisma model access",file.path,true);
    for (const item of dependencies) {
      const used = evidence.some((name) => item.pattern.test(name));
      const declared = manifest?.packages.some((name) => item.pattern.test(name));
      if (!used && !declared) continue;
      const scope = shared.has(item.id) ? "compose" : root;
      const to = role(`${scope}:dependency:${item.id}`, item.type, item.label, "Dependency identified from imports or package metadata. Deployment details need review.", 3, file.path, "", true);
      const push=file.text.match(/\.(?:rpush|lpush|ListRightPush(?:Async)?)\(\s*["']([\w:-]+)["']/i);
      const pop=file.text.match(/\.(?:lpop|rpop|ListLeftPop(?:Async)?)\(\s*["']([\w:-]+)["']/i);
      if (used && item.id==="redis" && pop) link(to,from,"async-message","Dequeue "+pop[1],file.path,true);
      else if (used && item.id==="redis" && push) link(from,to,"async-message","Enqueue "+push[1],file.path,true);
      else if (used && item.id==="postgres" && /\b(?:INSERT INTO|SELECT .+ FROM)\s+/i.test(file.text)) {
        const op=file.text.match(/\b(INSERT INTO|SELECT [^\n]+? FROM)\s+(\w+)/i);
        link(from,to,item.relation,op ? (/^INSERT/i.test(op[1])?"Write ":"Read ")+op[2] : "SQL query",file.path,true);
      } else if (used && item.id === "queue" && from.node.semanticType === "background-worker" && /\b(?:new\s+Worker\b|(?:consume|process)\s*\(|shared_task\b)/.test(file.text)) {
        link(to, from, "async-message", "Worker consumes jobs", file.path, true);
      } else link(from, to, used ? item.relation : "control-plane", used ? "Imports client library" : "Declared dependency", file.path, true);
    }
  }

  for (const root of new Set(files.map(({ path }) => rootFor(path)))) {
    const web = roles.get(`${root}:web`);
    const api = roles.get(`${root}:api`);
    if (web && api && packages.get(root)?.info?.packages.includes("next") && ![...flows.values()].some(({ connector }) => connector.source === web.node.id && connector.target === api.node.id)) {
      link(web, api, "control-plane", "Shares Next.js application", packages.get(root)!.file.path, true);
    }
  }

  const lanes = [0, 1, 2, 3].map((lane) => [...roles.values()].filter((item) => item.lane === lane));
  let column = 0;
  for (const lane of lanes.filter((items) => items.length)) {
    lane.forEach(({ node }, row) => {
      node.position = { x: 90 + (column + Math.floor(row / 8)) * 370, y: 80 + (row % 8) * 175 };
      node.dimensions = { width: 246, height: 112 };
    });
    column += Math.ceil(lane.length / 8);
  }
  const found = [...roles.values()];
  const diagram = diagramSchema.parse(createDiagram(title, found.map(({ node }) => node), [...flows.values()].map(({ connector }) => connector)));
  const observations = found.flatMap(({ node, files, routes }) => [
    `### ${node.name}`, "", `:::buildrax-node\n${node.id}\n:::`, "", ...[...files].slice(0, 8).map((path) => `- ${markdownFile(source, path)}`), "",
    ...(routes.size ? [`Routes found ${[...routes].slice(0, 16).map((path) => `\`${path}\``).join(", ")}`] : []), "",
  ]);
  const relationshipNotes = [...flows.values()].map(({ connector, path, inferred: assumption }) =>
    `- ${found.find(({ node }) => node.id === connector.source)?.node.name} → ${found.find(({ node }) => node.id === connector.target)?.node.name} · ${connector.label}${assumption ? " (inferred)" : ""} · ${markdownFile(source, path)}`);
  const partial = Boolean(source.partial || roles.size >= 32 || flows.size >= 64);
  const summary = `Repository architecture for ${title}. ${found.length} components and ${flows.size} relationships from ${files.length} sampled source files.`;
  const document = [
    "# Repository architecture", "", summary, "",
    ...(source.location && source.revision ? [`[Repository](${source.location.url}) · Revision \`${source.revision}\``] : ["Imported from a local source folder."]), "",
    `${source.entries.length.toLocaleString("en-US")} eligible file paths listed. ${files.length} source files read.${partial ? " The scan reached a file, graph, or host limit. For a narrower view, import a specific folder." : ""}`,
    ...(shared.size ? ["Matching Compose service images are treated as shared resources across packages. Verify the actual connection settings.", ""] : []),
    "Solid lines show source references. Dashed lines show inferred dependencies or relationships. Review deployment and runtime behavior separately.", "",
    "## Components and evidence", "", ...observations, "## Relationships", "", ...(relationshipNotes.length ? relationshipNotes : ["No cross-component relationships were established in the files read."]),
  ].join("\n");
  const ir = repositoryArchitecture(diagram,summary,found,[...flows.values()],routeNames);
  return { review:repositoryReview(source, files), ir, diagram, document, summary, scanned: files.length, paths: source.entries.length, partial };
}
