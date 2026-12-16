// @vitest-environment node
import { afterEach,beforeEach,expect,it,vi } from "vitest";
import { freeGeneration } from "@/lib/generation-jobs/free-generation";
import { GET, POST } from "./route";
import { GUEST_IDENTITY_COOKIE, issueGuestIdentity } from "@/lib/server/request-identity";

const {download,rpc,eq,synthesize}=vi.hoisted(()=>({download:vi.fn(),rpc:vi.fn(),eq:vi.fn(),synthesize:vi.fn()}));
vi.mock("@/lib/supabase/admin",()=>({createSupabaseAdminClient:()=>({storage:{from:()=>({download})},rpc,from:()=>({select:()=>({eq:(field:string,key:string)=>eq([key]),in:(_column:string,keys:string[])=>({eq:()=>eq(keys)})})})})}));
vi.mock("@/lib/supabase/server",()=>({createSupabaseServerClient:()=>null}));
vi.mock("@/lib/ai/gateway",()=>({runArchitectureSynthesis:synthesize}));
vi.mock("@/lib/server/generation-receipt",()=>({createGenerationReceipt:()=>"test"}));

const origin="https://buildraxai.netlify.app";
function submit(model="auto",cookie=issueGuestIdentity().token,address="192.0.2.1"){
  return new Request(origin+"/api/v1/guest-generation",{method:"POST",
    headers:{origin,host:"buildraxai.netlify.app","x-nf-client-connection-ip":address,cookie:GUEST_IDENTITY_COOKIE+"="+cookie},
    body:JSON.stringify({model,idempotencyKey:crypto.randomUUID(),request:{prompt:"Design a booking system for a dentist."}})});
}

beforeEach(()=>{
  vi.stubEnv("NODE_ENV","production");
  vi.stubEnv("AI_PROVIDER_ENABLED","true");
  vi.stubEnv("NETLIFY",undefined);
  vi.stubEnv("BUILD_RAX_NETLIFY","true");
  vi.stubEnv("OPENROUTER_API_KEY","fixture");
  vi.stubEnv("RATE_LIMIT_HMAC_SECRET","x".repeat(40));
  vi.stubEnv("AI_AUTO_ALLOW_CLAUDE","true");
  vi.stubEnv("ANTHROPIC_API_KEY","fixture");
  vi.stubGlobal("fetch",vi.fn(async ()=>new Response(null,{status:202})));
  const counts=new Map<string,number>();
  eq.mockImplementation((keys:string[])=>({data:keys.map(key=>({request_count:counts.get(key)??0}))}));
  rpc.mockImplementation((_,{scope_requests:scopes})=>{
    const allowed=scopes.every((s:{scope:string;requestLimit:number})=>(counts.get(s.scope)??0)<s.requestLimit);
    if(allowed) for(const s of scopes) counts.set(s.scope,(counts.get(s.scope)??0)+1);
    return {data:[{allowed,remaining:0,retry_after_seconds:300}]};
  });
  synthesize.mockImplementation(async (_,options)=>{
    await options.admitLiveProvider();
    return {data:{artifact:{checksums:{}}},meta:{model:options.provider.model}};
  });
});
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();vi.resetAllMocks();});

it("charges only delivered designs, including concurrent polls, and enforces both daily limits",async()=>{
  const cookie=issueGuestIdentity().token;
  const balance=async()=> (await (await GET(submit("auto",cookie))).json()).remaining;
  for(let i=0;i<11;i++) {
    const response=await POST(submit("auto",cookie));
    expect(response.status).toBe(202);
    const {job}=await response.json();
    const {scopes}=JSON.parse(String(vi.mocked(fetch).mock.calls[i][1]?.body));
    const poll=()=>GET(new Request(origin+"/api/v1/guest-generation?job="+job,{headers:submit("auto",cookie).headers}));
    expect(await balance()).toBe(10-Math.max(i-1,0));
    const stored=(status:number,body:unknown)=>({data:new Blob([JSON.stringify({status,body,scopes})])});
    if(!i) {
      download.mockResolvedValueOnce(stored(503,{})).mockResolvedValueOnce(stored(200,{}));
      expect((await poll()).status).toBe(503);
      expect((await poll()).status).toBe(502);
      expect(await balance()).toBe(10);
      continue;
    }
    download.mockResolvedValue(stored(200,{artifact:{ir:{},diagram:{nodes:[{}]},generationReceipt:"test"}}));
    expect((await Promise.all([poll(),poll()])).map(r=>r.status)).toEqual([200,200]);
    expect(await balance()).toBe(10-i);
  }
  expect((await POST(submit("auto"))).status).toBe(429);
  expect((await POST(submit("auto",cookie,"192.0.2.2"))).status).toBe(429);
});
it("rejects paid requests, invalid guests, cross-origin requests and missing trusted IP before admission",async()=>{
  expect((await POST(submit("claude"))).status).toBe(400);
  expect((await POST(submit("auto","invalid"))).status).toBe(401);
  const req=submit();
  req.headers.set("origin","https://example.org");
  expect((await POST(req)).status).toBe(403);
  expect((await POST(submit("auto",undefined,""))).status).toBe(503);
  vi.stubEnv("GUEST_FREE_AI","false");
  expect((await POST(submit())).status).toBe(404);
  expect(synthesize).not.toHaveBeenCalled();
  expect(rpc).not.toHaveBeenCalled();
});
it("charges only once for an automatic fallback and never sends requests to Claude",async()=>{
  synthesize.mockRejectedValueOnce(new Error("Transient provider error"));
  const response=await freeGeneration(submit(),"background");
  expect(response.status).toBe(200);
  expect((await response.json()).meta.model).toBe("openrouter/free");
  expect(rpc.mock.calls.filter(([,args])=>args.window_seconds===86400)).toHaveLength(0);
});

it("skips exhausted OpenRouter routes and hands Auto to the independent free fallback",async()=>{
  vi.stubEnv("GROQ_API_KEY","groq-fixture");
  const quota = Object.assign(new Error("free-models-per-day"),{status:429});
  synthesize.mockRejectedValueOnce(quota);
  const response=await freeGeneration(submit(),"background");
  expect(response.status).toBe(200);
  expect(synthesize.mock.calls.map(([,opts])=>opts.provider.id)).toEqual(["openrouter","groq"]);
  expect((await response.json()).meta.model).toBe("openai/gpt-oss-120b");
  synthesize.mockRejectedValueOnce(quota);
  expect((await freeGeneration(submit("nemotron"),"background")).status).toBe(429);
  expect(synthesize).toHaveBeenCalledTimes(3);
});

it("retains a bounded fallback window after timeouts without routing content blocks",async()=>{
  vi.stubEnv("GROQ_API_KEY","groq-fixture");
  synthesize.mockRejectedValueOnce(Object.assign(new Error("timeout"),{code:"gateway_timeout"}));
  expect((await freeGeneration(submit(),"background")).status).toBe(200);
  expect(synthesize.mock.calls[1][1].timeoutMs).toBeLessThanOrEqual(100000);
  const { AIContentBlockedError } = await import("@/lib/ai/errors");
  synthesize.mockRejectedValueOnce(new AIContentBlockedError());
  expect((await freeGeneration(submit(),"background")).status).toBe(422);
  expect(synthesize).toHaveBeenCalledTimes(3);
});
