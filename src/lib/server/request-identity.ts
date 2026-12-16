import "server-only";

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { HttpError, ServiceUnavailableError } from "./http";

export const GUEST_IDENTITY_COOKIE = "buildrax-guest-identity";
const DEFAULT_GUEST_TTL_MS = 24 * 60 * 60_000;
const MAX_GUEST_TTL_MS = 7 * 24 * 60 * 60_000;
const guestPayloadSchema = z.object({
  version: z.literal(1),
  id: z.string().uuid(),
  expiresAt: z.number().int().positive(),
}).strict();

export type RequestIdentity = {
  kind: "user" | "guest";
  subjectKey: string;
  userId: string | null;
  workspaceId: string | null;
};

function identitySecret() {
  const configured = process.env.RATE_LIMIT_HMAC_SECRET;
  if (configured && configured.length >= 32) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new ServiceUnavailableError("Request identity signing is not configured.");
  }
  return "buildrax-local-request-identity-secret";
}

function sign(value: string) {
  return createHmac("sha256", identitySecret()).update(value).digest("base64url");
}

export function netlifyClientKey(request: Request) {
  const netlify = process.env.BUILD_RAX_NETLIFY === "true" || process.env.NETLIFY === "true";
  const address = netlify ? request.headers.get("x-nf-client-connection-ip")?.trim() : undefined;
  return address && isIP(address) ? sign(`guest-client:${address}`) : null;
}

export function issueGuestIdentity(ttlMs = DEFAULT_GUEST_TTL_MS) {
  const boundedTtl = Math.max(60_000, Math.min(ttlMs, MAX_GUEST_TTL_MS));
  const expiresAt = Date.now() + boundedTtl;
  const encoded = Buffer.from(JSON.stringify({ version: 1, id: randomUUID(), expiresAt })).toString("base64url");
  return { token: `${encoded}.${sign(encoded)}`, expiresAt };
}

export function verifyGuestIdentity(token: string) {
  if (token.length > 512) throw new HttpError(401, "Guest session is invalid.");
  const [encoded, provided, extra] = token.split(".");
  if (!encoded || !provided || extra || token.length > 1_000) throw new HttpError(401, "Guest session is invalid.");
  const expected = sign(encoded);
  const providedBytes = Buffer.from(provided);
  const expectedBytes = Buffer.from(expected);
  if (providedBytes.length !== expectedBytes.length || !timingSafeEqual(providedBytes, expectedBytes)) {
    throw new HttpError(401, "Guest session is invalid.");
  }
  let payload: z.infer<typeof guestPayloadSchema>;
  try {
    payload = guestPayloadSchema.parse(JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")));
  } catch {
    throw new HttpError(401, "Guest session is invalid.");
  }
  if (payload.expiresAt <= Date.now()) throw new HttpError(401, "Your guest session expired. Refresh the page to continue.");
  return payload;
}

function cookieValue(request: Request, name: string) {
  const encodedName = `${name}=`;
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const candidate = part.trim();
    if (candidate.startsWith(encodedName)) {
      try { return decodeURIComponent(candidate.slice(encodedName.length)); }
      catch { return null; }
    }
  }
  return null;
}

function userSubjectKey(userId: string) {
  // Keep B07 subject keys stable so in-flight authenticated jobs remain readable.
  return createHash("sha256").update(`user:${userId}`).digest("hex");
}

function guestSubjectKey(guestId: string) {
  return createHmac("sha256", identitySecret()).update(`guest:${guestId}`).digest("hex");
}

export async function resolveRequestIdentity(request: Request): Promise<RequestIdentity> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    // A visitor without a session is a guest, not an outage.
    if (userError && !isAuthSessionMissingError(userError)) throw new ServiceUnavailableError("Request identity could not be verified.");
    if (user && !user.is_anonymous && (user.email_confirmed_at || user.phone_confirmed_at)) {
      const { data: membership, error } = await supabase
        .from("workspace_members")
        .select("workspace_id")
        .eq("user_id", user.id)
        .in("role", ["owner", "editor"])
        .order("created_at")
        .limit(1)
        .maybeSingle();
      if (error) throw new ServiceUnavailableError("Workspace membership could not be resolved.");
      return { kind: "user", subjectKey: userSubjectKey(user.id), userId: user.id, workspaceId: membership?.workspace_id ?? null };
    }
  }

  const token = request.headers.get("x-buildrax-guest-token") ?? cookieValue(request, GUEST_IDENTITY_COOKIE);
  if (token) {
    const guest = verifyGuestIdentity(token);
    return { kind: "guest", subjectKey: guestSubjectKey(guest.id), userId: null, workspaceId: null };
  }

  const legacyGuest = request.headers.get("x-buildrax-anonymous-session");
  if (process.env.NODE_ENV !== "production" && legacyGuest) {
    return { kind: "guest", subjectKey: guestSubjectKey(legacyGuest.slice(0, 200)), userId: null, workspaceId: null };
  }
  throw new HttpError(401, "Your browser session could not be confirmed. Refresh the page and try again.");
}
