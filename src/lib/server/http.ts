import { NextResponse } from "next/server";
import { z } from "zod";

const MAX_JSON_BYTES = 1_000_000;

export async function readJson(request: Request, maxBytes = MAX_JSON_BYTES) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxBytes) throw new HttpError(413, "Request body is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Request body must be valid JSON.");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let raw = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(raw + decoder.decode());
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => undefined);
        throw new HttpError(413, "Request body is too large.");
      }
      raw += decoder.decode(value, { stream: true });
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(400, "Request body must be valid JSON.");
  } finally {
    reader.releaseLock();
  }
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public headers?: HeadersInit) { super(message); }
}

export function inputValidationError(error: z.ZodError, requestId?: string) {
  return NextResponse.json({
    error: "Check the architecture inputs and try again.",
    stage: "input-validation",
    fieldErrors: error.flatten().fieldErrors,
    requestId,
  }, {
    status: 422,
    headers: requestId ? { "x-request-id": requestId } : undefined,
  });
}

export function apiError(error: unknown) {
  if (error instanceof HttpError) return NextResponse.json({ error: error.message }, { status: error.status, headers: error.headers });
  if (error && typeof error === "object" && "issues" in error) return NextResponse.json({ error: "Request validation failed.", details: error }, { status: 422 });
  console.error("BuildRAX API failure", { name: error instanceof Error ? error.name : "Unknown failure" });
  return NextResponse.json({ error: "The request could not be completed safely." }, { status: 500 });
}
