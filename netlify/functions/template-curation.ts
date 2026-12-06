export default async function handler() {
  if (process.env.TEMPLATE_CURATION_ENABLED !== "true") return new Response(null, { status: 204 });
  const siteUrl = process.env.URL;
  const secret = process.env.TEMPLATE_CURATION_SECRET;
  if (!siteUrl || !secret) return new Response("Template curation is not configured.", { status: 503 });
  const response = await fetch(new URL("/api/internal/template-curation", siteUrl), {
    method: "POST",
    headers: { authorization: `Bearer ${secret}` },
    signal: AbortSignal.timeout(24_000),
  });
  return new Response(await response.text(), {
    status: response.status,
    headers: { "content-type": response.headers.get("content-type") ?? "application/json" },
  });
}

export const config = { schedule: "30 2 * * *" };
