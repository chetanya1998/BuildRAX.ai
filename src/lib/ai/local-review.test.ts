// @vitest-environment node
import { validateArchitectureIR } from "@/lib/architecture-ir/validator";
import { expect, it } from "vitest";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { briefs } from "../../../tests/workload-prompts";
import { compileArchitectureIR } from "@/lib/architecture-ir/compiler";
import { validateGeneratedIR } from "./generation";
import { detailedDiagram } from "@/lib/domain/detailed-diagram";
import { workflowWalks } from "@/lib/domain/workflow-walks";
import { buildFlowPreview } from "@/lib/domain/flow-preview";
import { functionalRequirementsFromDescription } from "@/lib/intelligence/input";
import { generationResultSchema } from "@/lib/generation-jobs/schema";
import { gatewayMetadataSchema } from "./metadata";

const dir = process.env.LOCAL_REVIEW_INPUT;
const live = process.env.LOCAL_LIVE_REVIEW === "1";
const samples = ["shortener", "delivery", "streaming", "exchange", "factory"];
const origin = "http://127.0.0.1:3000";
let exhausted = false;
let cookie: string | undefined;

async function generate(prompt: string) {
  if (exhausted) throw new Error("Remaining runs blocked by rate limit");
  if (!cookie) {
    const guest = await fetch(origin+"/api/v1/guest-session", {method:"POST", headers:{origin}});
    cookie = guest.headers.get("set-cookie")?.split(";")[0];
    if (!guest.ok || !cookie) throw new Error("Local guest session unavailable");
  }
  const response = await fetch(origin+"/api/v1/local-generation", {
    method:"POST", headers:{origin, cookie, "content-type":"application/json"},
    body:JSON.stringify({idempotencyKey:crypto.randomUUID(), model:"auto", request:{prompt}}),
  });
  if (!response.ok) {
    const {error} = await response.json();
    exhausted = response.status === 429 && /daily|quota/i.test(error);
    throw new Error("Local generation failed ("+response.status+"): "+error);
  }
  return response.json();
}

it.skipIf(!dir && !live).each(samples)("verifies both views of the %s result", async slug => {
  const index = samples.indexOf(slug);
  const data = live ? await generate(briefs[index]) : JSON.parse(readFileSync(dir+"/rax-dynamic-"+index+".json","utf8"));
  const {ir} = generationResultSchema.shape.artifact.parse(data.artifact);
  const meta = gatewayMetadataSchema.parse(data.meta);
  expect(["openrouter","groq"]).toContain(meta.provider);
  if (meta.provider === "groq") expect(meta.model).toBe("openai/gpt-oss-120b");
  expect(meta.successfulCalls).toBeGreaterThan(0);
  expect(ir.requirements.functional).toEqual(functionalRequirementsFromDescription(briefs[index]));
  expect(ir.componentDesign).toBeDefined();
  expect(ir.provenance.templateId).toBeUndefined();
  expect(ir.componentDesign!.components.length).toBeGreaterThan(ir.components.length);
  expect(validateArchitectureIR(ir).errors).toEqual([]);
  const diagram = compileArchitectureIR(validateGeneratedIR(ir).ir);
  for(const view of [diagram, detailedDiagram(diagram,ir)]) {
    const trace = buildFlowPreview(view);
    expect(trace.covered).toBe(view.nodes.length);
    expect(trace.steps.filter(step=>step.arc)).toHaveLength(view.connectors.length);
  }
  const folder = live ? ".local-designs/revised" : ".local-designs";
  if (live) expect(ir.componentDesign?.workflows?.length).toBeGreaterThan(0);
  mkdirSync(folder, {recursive:true});
  writeFileSync(folder+"/"+slug+".json",JSON.stringify({ir,model:meta.model}));
}, 285_000);

// Independently edited proposals never enter the live prompt or provider path.
const edits = process.env.LOCAL_REVIEW_EDITS;
it.skipIf(!edits).each(samples)("checks the engineering revision of %s", async slug => {
  const {compileDesign,designProposal} = await import("./compact-design");
  const proposal = designProposal.parse(JSON.parse(readFileSync(edits+"/review-"+slug+".json","utf8")));
  const ir = compileDesign({prompt:briefs[samples.indexOf(slug)]},proposal);
  ir.provenance.strategy = "manual-edit";
  expect(validateArchitectureIR(ir).errors).toEqual([]);
  const diagram = compileArchitectureIR(validateGeneratedIR(ir).ir);
  for (const view of [diagram,detailedDiagram(diagram,ir)]) {
    const walks = workflowWalks(view,ir.componentDesign!,view!==diagram);
    expect(walks.length).toEqual(proposal.workflows.length);
    expect(walks.every(w=>w.complete && w.steps.length>0)).toBe(true);
    const preview = buildFlowPreview(view);
    expect(preview.covered).toEqual(view.nodes.length);
    expect(preview.steps.filter(s=>s.arc)).toHaveLength(view.connectors.length);
  }
  mkdirSync(".local-designs/review", {recursive:true});
  writeFileSync(".local-designs/review/"+slug+".json",JSON.stringify({ir,model:"Engineering review"}));
});
