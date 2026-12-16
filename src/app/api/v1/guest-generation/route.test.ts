// @vitest-environment node
import { afterEach,beforeEach,expect,it,vi } from "vitest";
import { freeGeneration } from "@/lib/generation-jobs/free-generation";
import { GET, POST } from "./route";
import { GUEST_IDENTITY_COOKIE, issueGuestIdentity } from "@/lib/server/request-identity";

const {rpc,eq,synthesize}=vi.hoisted(()=>({rpc:vi.fn(),eq:vi.fn(),synthesize:vi.fn()}));
vi.mock("@/lib/supabase/admin",()=>({createSupabaseAdminClient:()=>({rpc,from:()=>({select:()=>({in:()=>({eq})})})})}));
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

it("stops at ten by either network or signed browser and reads the tightest balance without spending",async()=>{
  const cookie=issueGuestIdentity().token;
  for(let i=0;i<10;i++) expect((await POST(submit(["auto","nemotron","gemma","gemma-fast"][i%4],cookie))).status).toBe(202);
  expect((await POST(submit("auto"))).status).toBe(429);
  expect((await POST(submit("auto",cookie,"192.0.2.2"))).status).toBe(429);
  expect(fetch).toHaveBeenCalledTimes(10);
  expect(rpc.mock.calls[0][1]).toMatchObject({window_seconds:86400,scope_requests:[{requestLimit:10},{requestLimit:10}]});
  eq.mockResolvedValue({data:[{request_count:2},{request_count:8}]});
  expect(await (await GET(submit("auto",cookie))).json()).toMatchObject({remaining:2,limit:10});
  expect(rpc).toHaveBeenCalledTimes(12);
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
