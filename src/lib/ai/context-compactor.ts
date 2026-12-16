import type { GenerationRequest } from "@/lib/domain/schema";

// Only the inference copy changes. Preserve ordering and scope, even when
// the same requirement occurs under different features or deployment stages.
export function compactRequest(request: GenerationRequest) {
  const raw = request.prompt;
  // Whitespace and literal identifiers may be significant in technical samples.
  if (/\x60\x60\x60|~~~|^\t|^ {4}|\[repeat:/m.test(raw)) return {request};
  const lines = raw.replace(/\r\n/g, "\n").split("\n").filter(line => line.trim());
  const seen = new Set<string>();
  const repeated = new Map<string,string>();
  for (const line of lines) {
    if (line.length < 120) continue;
    if (seen.has(line) && !repeated.has(line)) repeated.set(line, "[repeat:" + (repeated.size+1) + "]");
    seen.add(line);
  }
  const plain = {request:{...request,prompt:lines.join("\n")}};
  if (!repeated.size) return plain;
  const definitions = Object.fromEntries([...repeated].map(([line,key])=>[key,line]));
  const packed = {
    substituteEachMarkerVerbatim:definitions,
    request:{...request,prompt:lines.map(line=>repeated.get(line) ?? line).join("\n")},
  };
  return JSON.stringify(packed).length < JSON.stringify(plain).length ? packed : plain;
}
