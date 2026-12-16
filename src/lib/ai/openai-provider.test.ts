// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";
import { briefs } from "../../../tests/workload-prompts";
import { createDiagram } from "@/lib/domain/factory";
import { AIContentBlockedError } from "./errors";
import { generateArchitecture } from "./generation";
import { ResponsesArchitectureProvider } from "./openai-provider";

const request = { prompt: "Design a multi-tenant SaaS with a browser app, API, database, worker, queue and identity provider.", templateId: "multi-tenant-saas" };
const config = { id: "openrouter", model: "openai/gpt-5.4-mini", apiKey: "fixture-key" } as const;
const safe = () => Response.json({ choices: [{ finish_reason: "stop", message: { content: "safe" } }] });

function architectureProposal() {
  const names = ["Screen", "Router", "Orders", "Stock", "Payments", "Delivery", "Receipt"];
  const parts = names.map((name,i) => ({id: "p"+i, name, type:"backend-service", technology:"Go", task:"Handle "+name}));
  return {
    title:"Orders", summary:"From screen to delivery",
    systems: parts.slice(0,6).map((part,i)=>({name:part.name,parts:i===5 ? [part,parts[6]] : [part]})),
    links: parts.slice(1).map((part,i)=>({from:parts[i].id,to:part.id,type:"http-rest",payload:"Order"})),
    workflows: [{name:"Order",start:"p0",steps:[{to:"p1",type:"http-rest",payload:"Order"}],outcome:"Receipt",onFailure:"Release stock"}],
    decisions: [{title:"Availability",rationale:"Retry once"}],
  };
}

function modelResponse(output: unknown) {
  return Response.json({
    id: "response-test",
    status: "completed",
    output: [{ type: "message", content: [{ type: "output_text", text: JSON.stringify(output) }] }],
    usage: { input_tokens: 10, output_tokens: 20, total_tokens: 30 },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("OpenRouter architecture provider", () => {
  it("uses OpenRouter for a validated architecture and moderates both sides of the request", async () => {
    vi.stubEnv("AI_PROVIDER", "openrouter");
    vi.stubEnv("OPENROUTER_API_KEY", config.apiKey);
    vi.stubEnv("OPENROUTER_MODEL", config.model);
    const api = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(safe())
      .mockResolvedValueOnce(modelResponse(architectureProposal()))
      .mockResolvedValueOnce(safe());
    vi.stubGlobal("fetch", api);

    const result = await generateArchitecture(request);

    expect(result).toMatchObject({ provider: "openrouter", model: config.model, usage: { totalTokens: 30 } });
    expect(api.mock.calls.map(([url]) => String(url))).toEqual([
      "https://openrouter.ai/api/v1/chat/completions",
      "https://openrouter.ai/api/v1/responses",
      "https://openrouter.ai/api/v1/chat/completions",
    ]);
    expect(new Headers(api.mock.calls[1][1]?.headers).get("authorization")).toBe(`Bearer ${config.apiKey}`);
    expect(JSON.parse(api.mock.calls[1][1]?.body as string)).toMatchObject({
      model: config.model, store: false, provider: { require_parameters: true },
      text: { format: { type: "json_schema", strict: true } },
    });
  });

  it.each(briefs.map((prompt,i)=>({prompt,index:i+1})))("sends complete brief $index without a server-proposed topology", async ({prompt}) => {
    const api = vi.fn<typeof fetch>().mockResolvedValueOnce(safe())
      .mockResolvedValueOnce(modelResponse(architectureProposal())).mockResolvedValueOnce(safe());
    vi.stubGlobal("fetch", api);
    const result = await generateArchitecture({prompt}, {provider:new ResponsesArchitectureProvider(config)});
    const payload = JSON.parse(api.mock.calls[1][1]?.body as string);
    expect(JSON.parse(payload.input[1].content)).toEqual({request:{prompt:prompt.replace(/\n{2,}/g,"\n")}});
    expect(result.ir.components.map(c=>c.name)).toEqual(architectureProposal().systems.map(s=>s.name));
    expect(result.ir.componentDesign?.flows.map(f=>[f.source,f.target])).toEqual(architectureProposal().links.map(l=>[l.from,l.to]));
  });

  it("asks the model to reconnect an isolated part without replacing the architecture", async () => {
    const proposal = architectureProposal();
    const api = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(safe())
      .mockResolvedValueOnce(modelResponse({...proposal, links:proposal.links.slice(0,-1)}))
      .mockResolvedValueOnce(safe())
      .mockResolvedValueOnce(modelResponse({links:proposal.links.slice(-1)}))
      .mockResolvedValueOnce(safe());
    vi.stubGlobal("fetch", api);
    const result = await generateArchitecture(request, {provider:new ResponsesArchitectureProvider(config)});
    expect(result.repairCalls).toBe(1);
    expect(result.ir.componentDesign?.components.map(p=>p.id)).toEqual(proposal.systems.flatMap(s=>s.parts.map(p=>p.id)));
    expect(result.ir.componentDesign?.flows).toHaveLength(proposal.links.length);
    const correction = JSON.parse(api.mock.calls[3][1]?.body as string);
    expect(correction.input[1].content).toContain("Connect all parts to one architecture: p6");
    expect(correction.text.format.name).toBe("buildrax_links");
  });

  it.each([
    ["nvidia/nemotron-3.5-super-vl:free", "json_schema"],
    ["openrouter/free", "json_schema"],
    ["z-ai/glm-5.3:free", "json_schema"],
    ["google/gemma-4-31b-it:free", "json_object"],
  ] as const)("generates with %s and keeps all three calls on the free model", async (model, freeFormat) => {
    function chat(output: unknown) {
      return Response.json({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(output) } }], usage: { prompt_tokens: 10, completion_tokens: 20 } });
    }
    const api = vi.fn<typeof fetch>().mockResolvedValueOnce(chat({ safe: true })).mockResolvedValueOnce(chat(architectureProposal())).mockResolvedValueOnce(chat({ safe: true }));
    vi.stubGlobal("fetch", api);
    const result = await generateArchitecture(request, { provider: new ResponsesArchitectureProvider({ id: "openrouter", model, freeFormat, apiKey: "fixture-free" }) });
    expect(result).toMatchObject({ provider: "openrouter", model, validation: { valid: true }, usage: { totalTokens: 30, estimatedCostUsd: 0 } });
    expect(api).toHaveBeenCalledTimes(3);
    for (const [url, init] of api.mock.calls) {
      expect(String(url)).toBe("https://openrouter.ai/api/v1/chat/completions");
      expect(JSON.parse(init?.body as string)).toMatchObject({ model, response_format: { type: freeFormat }, provider: { require_parameters: true } });
    }
  });

  it("uses Claude Messages with its own API key and validates the returned architecture", async () => {
    function message(output: unknown) {
      return Response.json({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(output) }], usage: { input_tokens: 10, output_tokens: 20 } });
    }
    const api = vi.fn<typeof fetch>().mockResolvedValueOnce(message({ safe: true })).mockResolvedValueOnce(message(architectureProposal())).mockResolvedValueOnce(message({ safe: true }));
    vi.stubGlobal("fetch", api);
    const result = await generateArchitecture(request, { provider: new ResponsesArchitectureProvider({ id: "anthropic", model: "claude-sonnet-5-5", apiKey: "fixture-claude" }) });
    expect(result).toMatchObject({ provider: "anthropic", validation: { valid: true }, usage: { totalTokens: 30 } });
    expect(api).toHaveBeenCalledTimes(3);
    for (const [url, init] of api.mock.calls) {
      expect(String(url)).toBe("https://api.anthropic.com/v1/messages");
      expect(new Headers(init?.headers).get("x-api-key")).toBe("fixture-claude");
      const payload = JSON.parse(init?.body as string);
      expect(payload.output_config.format).toMatchObject({ type: "json_schema", schema: { type: "object" } });
      expect(JSON.stringify(payload.output_config.format)).not.toMatch(/"(?:minItems|minLength|pattern)":/);
    }
  });

  it("does not attempt synthesis after an invalid free safety verdict", async () => {
    const api = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ choices: [{ finish_reason: "stop", message: { content: "{}" } }] }));
    vi.stubGlobal("fetch", api);
    const provider = new ResponsesArchitectureProvider({ id: "openrouter", model: "nvidia/nemotron-3.5-super-vl:free", freeFormat: "json_schema", apiKey: "fixture-free" });
    await expect(generateArchitecture(request, { provider })).rejects.toThrow("content safety service returned no verdict");
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("compiles a safe canvas edit through the same provider", async () => {
    const proposal = { explanation: "Add a cache to reduce repeat reads.", add: [{ key: "cache", type: "cache", name: "Read cache", description: "Stores repeated reads." }], update: [], remove: [], connect: [], disconnect: [] };
    const api = vi.fn<typeof fetch>().mockResolvedValueOnce(safe()).mockResolvedValueOnce(modelResponse(proposal)).mockResolvedValueOnce(safe());
    vi.stubGlobal("fetch", api);

    const result = await new ResponsesArchitectureProvider(config).proposeEdit(createDiagram("Orders"), "Add a cache", [], new AbortController().signal);

    expect(result.reply).toBe(proposal.explanation);
    expect(result.plan.addedNodes).toMatchObject([{ name: "Read cache", semanticType: "cache" }]);
  });

  it.each([["unsafe\nS1", AIContentBlockedError], ["unknown", Error]])("stops before synthesis for moderation verdict %s", async (verdict, errorType) => {
    const api = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ choices: [{ finish_reason: "stop", message: { content: verdict } }] }));
    vi.stubGlobal("fetch", api);

    await expect(new ResponsesArchitectureProvider(config).proposeEdit(createDiagram("Orders"), "Add a cache", [], new AbortController().signal)).rejects.toThrow(errorType);
    expect(api).toHaveBeenCalledOnce();
  });
});

it("uses Groq's independent endpoint, validates both sides and resolves unique part aliases",async()=>{
  const proposal=architectureProposal();
  proposal.workflows[0].start="Screen";
  proposal.links[1].from="P1";
  const chat=(output:unknown)=>Response.json({choices:[{finish_reason:"stop",message:{content:JSON.stringify(output)}}]});
  const api=vi.fn<typeof fetch>().mockResolvedValueOnce(chat({safe:true})).mockResolvedValueOnce(chat(proposal)).mockResolvedValueOnce(chat({safe:true}));
  vi.stubGlobal("fetch",api);
  const provider=new ResponsesArchitectureProvider({id:"groq",model:"openai/gpt-oss-120b",apiKey:"test-groq",freeFormat:"json_schema"});
  const result=await generateArchitecture(request,{provider});
  expect(result.validation.valid).toBe(true);
  expect(result.ir.componentDesign?.workflows?.[0].path).toEqual(["p0","p1"]);
  expect(api).toHaveBeenCalledTimes(3);
  for(const [url,init] of api.mock.calls){
    expect(String(url)).toBe("https://api.groq.com/openai/v1/chat/completions");
    const body=JSON.parse(init?.body as string);
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.provider).toBeUndefined();
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-groq");
  }
});

it("packs a 12k brief only for inference and retains scoped constraints and the raw safety input", async () => {
  const rule = "Never export customer data outside the European Union. Require explicit user consent for each transfer and retain logs for 90 days.";
  const tail = "In production require p99 below 80 ms.";
  const prompt = Array.from({length:83},(_,i)=>"Feature "+i+":\n"+rule).join("\n").padEnd(12000-tail.length,"\n")+tail;
  const api = vi.fn<typeof fetch>().mockResolvedValueOnce(safe())
    .mockResolvedValueOnce(modelResponse(architectureProposal())).mockResolvedValueOnce(safe());
  vi.stubGlobal("fetch",api);
  const result = await generateArchitecture({prompt,scale:"large"}, {provider:new ResponsesArchitectureProvider(config)});
  expect(api).toHaveBeenCalledTimes(3);
  expect(JSON.parse(api.mock.calls[0][1]?.body as string).messages[0].content).toBe(JSON.stringify({prompt,scale:"large"}));
  const packed = JSON.parse(api.mock.calls[1][1]?.body as string).input[1].content;
  expect(packed.length).toBeLessThan(3000);
  const {request,substituteEachMarkerVerbatim} = JSON.parse(packed);
  expect(request.scale).toBe("large");
  expect(request.prompt.replaceAll("[repeat:1]",substituteEachMarkerVerbatim["[repeat:1]"])).toBe(prompt.replace(/\n+/g,"\n"));
  expect(JSON.stringify(result.ir)).not.toContain("[repeat:");
});

it("patches only a broken workflow transition after deduplication without resending the brief", async () => {
  const proposal = architectureProposal();
  proposal.links.unshift(proposal.links[0]);
  proposal.workflows.push({...proposal.workflows[0],name:"Retry",steps:[{to:"p0",type:"http-rest",payload:"Retry"}]});
  const api=vi.fn<typeof fetch>().mockResolvedValueOnce(safe()).mockResolvedValueOnce(modelResponse(proposal))
    .mockResolvedValueOnce(safe()).mockResolvedValueOnce(modelResponse({links:[],replacements:[{id:"link-6",steps:[
      {to:"p1",type:"http-rest",payload:"Retry"},{to:"p0",type:"http-rest",payload:"Result"},
    ]}]})).mockResolvedValueOnce(safe());
  vi.stubGlobal("fetch",api);
  const result=await generateArchitecture(request,{provider:new ResponsesArchitectureProvider(config)});
  const repair=JSON.parse(api.mock.calls[3][1]?.body as string).input[1].content;
  expect(repair).not.toContain(request.prompt);
  expect(JSON.parse(repair).broken).toMatchObject([{id:"link-6",source:"p0",target:"p0"}]);
  expect(result.ir.componentDesign?.workflows?.map(w=>w.path)).toEqual([["p0","p1"],["p0","p1","p0"]]);
  expect(result.validation.valid).toBe(true);
});
