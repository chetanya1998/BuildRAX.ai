import "server-only";
import { HttpError } from "@/lib/server/http";
import { resolveRequestIdentity } from "@/lib/server/request-identity";
import { signJob, results, resultPath } from "./guest-result";

const headers={"cache-control":"private, no-store"};
async function storageKey(request:Request,job:string){
  const identity=await resolveRequestIdentity(request);
  if(identity.kind!=="guest") throw new HttpError(403,"This generation belongs to a guest.");
  return signJob(identity.subjectKey+":"+job);
}

export async function queueGuest(request:Request,submission:unknown) {
  const job=Date.now()+"-"+crypto.randomUUID();
  const key=await storageKey(request,job);
  const body=JSON.stringify({key,until:Date.now()+120000,submission});
  const endpoint=new URL("/.netlify/functions/guest-ai-background",process.env.URL || "https://buildraxai.netlify.app");
  const response=await fetch(endpoint,{method:"POST",redirect:"error",headers:{
    "content-type":"application/json","x-buildrax-job":signJob(body)
  },body,signal:AbortSignal.timeout(10000)});
  if(response.status!==202) throw new HttpError(503,"The free AI worker is unavailable.");
  return Response.json({pending:true,job},{status:202,headers});
}

export async function pollGuest(request:Request,job:string) {
  const age=Date.now()-Number(job.slice(0,13));
  if(!/^\d{13}-[\da-f-]{36}$/.test(job)||age<0||age>300000)
    throw new HttpError(410,"The free AI session expired.");
  const path=resultPath(await storageKey(request,job));
  const store=results();
  const {data,error}=await store.download(path);
  if(error && age>30000) throw new HttpError(503,"The free AI worker could not start.");
  const value=data?JSON.parse(await data.text()):null;
  if(!value || value.pending) return Response.json({pending:true,job},{status:202,headers});
  await store.remove([path]);
  return Response.json(value.body,{status:value.status,headers});
}
