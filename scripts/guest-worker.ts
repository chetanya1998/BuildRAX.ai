import { verifyJob,results,resultPath } from "../src/lib/generation-jobs/guest-result";
import { freeGeneration } from "../src/lib/generation-jobs/free-generation";
import { z } from "zod";

const jobSchema=z.object({key:z.string().regex(/^[a-f0-9]{64}$/),until:z.number(),submission:z.unknown(),scopes:z.array(z.string().startsWith("guest-success:")).length(2).optional()});
export default async function handler(request:Request) {
  const body=await request.text();
  if(!verifyJob(body,request.headers.get("x-buildrax-job")??"")) return;
  const {key,until,submission,scopes}=jobSchema.parse(JSON.parse(body));
  if(until<Date.now() || process.env.GUEST_FREE_AI==="false" || process.env.AI_PROVIDER_ENABLED!=="true") return;
  const store=results();
  const path=resultPath(key);
  // Atomic claim prevents duplicate delivery from repeating provider work.
  const options={contentType:"application/json",cacheControl:"0"};
  const claimed=await store.upload(path,JSON.stringify({pending:true}),options);
  if(claimed.error) {
    if(claimed.error.message.includes("already exists")) return;
    throw new Error("Unable to reserve guest result");
  }
  const response=await freeGeneration(new Request("https://worker.invalid",{method:"POST",body:JSON.stringify(submission)}),"background");
  const value=JSON.stringify({status:response.status,scopes,body:await response.json()});
  const saved=await store.update(path,value,options);
  if(saved.error) throw new Error("Unable to save guest result");
  // Remove abandoned jobs on subsequent runs. Keep results briefly for delivery retries.
  const {data}=await store.list("guest-generation",{limit:50,sortBy:{column:"created_at",order:"asc"}});
  const expired=data?.filter(item=>item.created_at && Date.parse(item.created_at)<Date.now()-900000).map(item=>"guest-generation/"+item.name);
  if(expired?.length) await store.remove(expired);
}
