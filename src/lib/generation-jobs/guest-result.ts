import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { ServiceUnavailableError } from "@/lib/server/http";

export function signJob(text: string) {
  const key = process.env.RATE_LIMIT_HMAC_SECRET;
  if (!key || key.length<32) throw new ServiceUnavailableError("Job signing unavailable");
  return createHmac("sha256",key).update("guest-generation:v1:"+text).digest("hex");
}

export function verifyJob(text:string,signature:string) {
  return /^[a-f0-9]{64}$/.test(signature) && timingSafeEqual(Buffer.from(signature),Buffer.from(signJob(text)));
}

export function results() {
  const admin=createSupabaseAdminClient();
  if (!admin) throw new ServiceUnavailableError("Guest result storage unavailable");
  return admin.storage.from("architecture-version-archive");
}

export function resultPath(key:string) {
  return "guest-generation/"+key+".json";
}
