import { describe, expect, it } from "vitest";
import { architectureIRFromDiagram, presentationFromDiagram, validateArchitectureArtifact } from "@/lib/architecture-ir/snapshot";
import { componentEvidence } from "@/lib/reference-design/architecture";
import { analyzeRepository } from "./analyze";
import { parseRepositoryLocation, selectRepositorySources } from "./source";

describe("repository architecture import", () => {
  it("maps a request and job end to end and preserves evidence on a valid editable artifact", () => {
    const files = [
      { path: "package.json", text: '{"dependencies":{"next":"*","pg":"*","bullmq":"*"}}' },
      { path: "app/page.tsx", text: 'export default function Page() { fetch("/api/orders/123"); }' },
      { path: "app/api/orders/[id]/route.ts", text: 'import { Queue } from "bullmq"; import { Pool } from "pg";' },
      { path: "workers/orders.ts", text: 'import { Worker } from "bullmq"; new Worker("orders", handle);' },
    ];
    const revision = "a".repeat(40);
    const result = analyzeRepository({ name: "team/orders", location: parseRepositoryLocation("https://github.com/team/orders"), revision, entries: files, files });
    const { diagram, document } = result;
    const web = diagram.nodes.find(({ semanticType }) => semanticType === "frontend-app")!;
    const api = diagram.nodes.find(({ name }) => name === "API")!;
    const queue = diagram.nodes.find(({ semanticType }) => semanticType === "queue")!;
    const worker = diagram.nodes.find(({ semanticType }) => semanticType === "background-worker")!;
    expect(diagram.connectors).toEqual(expect.arrayContaining([
      expect.objectContaining({ source: web.id, target: api.id, label: "Calls /api/orders/123", style: "solid" }),
      expect.objectContaining({ source: api.id, target: queue.id, type: "async-message", style: "dashed" }),
      expect.objectContaining({ source: queue.id, target: worker.id, label: "Worker consumes jobs", style: "dashed" }),
    ]));
    expect(componentEvidence(web)?.source).toBe(`https://github.com/team/orders/blob/${revision}/app/page.tsx`);
    expect(document).toContain("Routes found `/api/orders/[id]`");
    expect(document).toContain("%5Bid%5D/route.ts");
    expect(validateArchitectureArtifact(architectureIRFromDiagram(diagram), presentationFromDiagram(diagram)).valid).toBe(true);
  });

  it("keeps unsupported external links, credentials, generated files, and oversized files out of the scan", () => {
    expect(() => parseRepositoryLocation("https://github.com.evil.example/team/repo")).toThrow();
    expect(() => parseRepositoryLocation("https://token@github.com/team/repo")).toThrow();
    expect(() => parseRepositoryLocation("https://github.com/team/repo/tree/%2e%2e%2fmain")).toThrow();
    expect(parseRepositoryLocation("https://gitlab.com/team/subgroup/repo/-/tree/main/services/api")).toMatchObject({ host: "gitlab", name: "team/subgroup/repo", ref: "main", folder: "services/api" });
    expect(parseRepositoryLocation("https://bitbucket.org/team/repo/src/main/", "feature/v2")).toMatchObject({ host: "bitbucket", ref: "feature/v2" });
    expect(selectRepositorySources([
      { path: ".env.local" }, { path: "src/credentials.ts" }, { path: "node_modules/pkg/index.js" }, { path: "assets/private.key" },
      { path: "src/large.ts", size: 100_000 }, { path: "src/main.py" },
    ]).map(({ path }) => path)).toEqual(["src/main.py"]);
  });
});
