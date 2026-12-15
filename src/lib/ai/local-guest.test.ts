import { afterEach, expect, it, vi } from "vitest";
import { localGuestEnabled } from "./local-guest";
import { compileDesign, designProposal } from "./compact-design";
import { componentViewIR } from "@/lib/architecture-ir/schema";
import { validateGeneratedIR } from "./generation";

afterEach(() => vi.unstubAllEnvs());

it("only admits opted-in development on loopback", () => {
  vi.stubEnv("LOCAL_GUEST_AI", "true");
  vi.stubEnv("NODE_ENV", "production");
  expect(localGuestEnabled("localhost:3000")).toBe(false);
  vi.stubEnv("NODE_ENV", "development");
  expect(localGuestEnabled("localhost:3000")).toBe(true);
  expect(localGuestEnabled("127.0.0.1:3000")).toBe(true);
  expect(localGuestEnabled("localhost.example.org")).toBe(false);
  vi.stubEnv("LOCAL_GUEST_AI", "false");
  expect(localGuestEnabled("localhost:3000")).toBe(false);
});

it("preserves the proposed topology even for a familiar workload and rejects broken paths", () => {
  const parts = Array.from({length:8}, (_,i)=>({id:"a"+i,name:"Custom "+i,type:"backend-service",technology:"Go",task:"Route "+i}));
  const proposal = designProposal.parse({
    title:"Custom service",summary:"A unique set of services",
    systems:parts.slice(0,6).map((part,i)=>({name:part.name,parts:i===5?parts.slice(5):[part]})),
    links:parts.slice(1).map((part,i)=>({from:parts[i].id,to:part.id,type:"grpc",payload:"Message"})),
    workflows:[{name:"Read",start:"a0",steps:[{to:"a1",type:"grpc",payload:"Message"}],outcome:"Record",onFailure:"Retry once"}],
    decisions:[{title:"Read",rationale:"Prefer bounded latency"}],
  });
  const request = {prompt:"Design a Bitly URL shortener with analytics."};
  const {ir} = validateGeneratedIR(compileDesign(request,proposal));
  expect(ir.components.map(c=>c.name)).toEqual(parts.slice(0,6).map(p=>p.name));
  expect(ir.flows).toHaveLength(5);
  expect(componentViewIR(ir).flows).toHaveLength(7);
  expect(()=>validateGeneratedIR({...ir,flows:ir.flows.slice(1)})).toThrow();
  proposal.links.pop();
  expect(()=>validateGeneratedIR(compileDesign(request,proposal))).toThrow();
  proposal.links[0].to = "unknown";
  expect(()=>compileDesign(request,proposal)).toThrow();
});

it("derives real edges from workflow steps and rejects a reversed path even when all nodes are connected", () => {
  const parts = Array.from({length:7}, (_,i)=>({id:"p"+i,name:"Service "+i,type:"backend-service",technology:"Go",task:"Process "+i}));
  const proposal = designProposal.parse({
    title:"Change pipeline",summary:"Seven steps",
    systems:parts.slice(0,6).map((p,i)=>({name:p.name,parts:i===5?parts.slice(5):[p]})),
    links:[],
    workflows:[{name:"Publish",start:"p0",steps:parts.slice(1).map(p=>({to:p.id,type:"grpc",payload:"Revision"})),
      outcome:"Published revision",onFailure:"Resume from checkpoint"}],
    decisions:[{title:"Deadline",rationale:"Reserve time for delivery"}],
  });
  const {ir} = validateGeneratedIR(compileDesign({prompt:"Publish changes within 100 milliseconds."},proposal));
  expect(ir.requirements.nonFunctional[0]).toContain("100 milliseconds");
  expect(ir.flows).toHaveLength(5);
  expect(ir.componentDesign?.flows).toHaveLength(6);
  const workflow = ir.componentDesign!.workflows![0];
  expect(workflow.path).toEqual(parts.map(p=>p.id));
  workflow.path.reverse();
  expect(()=>validateGeneratedIR(ir)).toThrow();
});
