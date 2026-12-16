import { expect, type Page } from "@playwright/test";
import { getTemplate } from "../../src/lib/domain/templates";
import type { ArchitectureIR } from "../../src/lib/architecture-ir/schema";
import { buildArchitectureIR, compileArchitectureIR } from "../../src/lib/architecture-ir/compiler";
import { presentationFromDiagram } from "../../src/lib/architecture-ir/snapshot";
import type { Diagram } from "../../src/lib/domain/schema";

/** Exercise the real legacy-to-current recovery path with a deterministic document. */
export async function openDiagramFixture(page: Page, diagram: Diagram, ir?: ArchitectureIR) {
  await page.goto("/start");
  await page.evaluate(async ({diagram,architecture}) => {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open("buildrax-guest", 30);
      request.onupgradeneeded = () => {
        const drafts = request.result.createObjectStore("drafts", { keyPath: "id" });
        drafts.createIndex("updatedAt", "updatedAt"); drafts.createIndex("status", "status");
        const queue = request.result.createObjectStore("pendingProjectSaves", { keyPath: "diagramId" });
        queue.createIndex("queuedAt", "queuedAt");
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction("drafts", "readwrite");
        tx.objectStore("drafts").put({ id: diagram.id, diagram, architecture, startedBlank: true, status: "ready", createdAt: diagram.createdAt, updatedAt: diagram.updatedAt });
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => { db.close(); reject(tx.error); };
      };
    });
  }, {diagram, architecture:ir ? {ir,presentation:presentationFromDiagram(diagram),irVersion:1} : undefined});
  await page.goto(`/draft/${diagram.id}`);
  await expect(page.getByLabel("Browser recovery status")).toHaveText("Saved locally");
}

// Use the same node geometry as the SaaS template in an owned drawing.
// Library and generated architectures are read-only.
export async function openDrawing(page: Page) {
  const diagram = structuredClone(getTemplate("multi-tenant-saas")!.diagram);
  diagram.id = crypto.randomUUID();
  await openDiagramFixture(page, diagram);
}

export async function openScenarioDrawing(page: Page) {
  const ir=buildArchitectureIR({templateId:"multi-tenant-saas",prompt:"Design a multi-tenant SaaS application."});
  await openDiagramFixture(page, compileArchitectureIR(ir), ir);
}
