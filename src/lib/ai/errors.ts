export class AIOutputError extends Error {
  readonly code = "invalid_model_output" as const;

  constructor(message = "The model did not return a usable architecture.") {
    super(message);
    this.name = "AIOutputError";
  }
}

export class AISemanticValidationError extends Error {
  readonly code = "semantic_validation_failed" as const;

  constructor(public readonly reasons: string[]) {
    super("The generated architecture did not satisfy BuildRAX semantic rules.");
    this.name = "AISemanticValidationError";
  }
}

export class AIContentBlockedError extends Error {
  readonly code = "content_blocked" as const;
  constructor() { super("This content can’t be used to generate an architecture. Revise the request and try again."); }
}

export function classifyAIError(error: unknown) {
  if (error instanceof AIOutputError || error instanceof AISemanticValidationError || error instanceof AIContentBlockedError) return error.code;
  if (error && typeof error === "object" && "status" in error && error.status === 402) return "provider_billing";
  if (error && typeof error === "object" && "status" in error && error.status === 404) return "model_unavailable";
  if (error && typeof error === "object" && "status" in error && error.status === 429) return "provider_rate_limited";
  if (error && typeof error === "object" && "code" in error && error.code === "gateway_configuration") return "configuration";
  if (error && typeof error === "object" && "code" in error && error.code === "gateway_timeout") return "provider_timeout";
  if (error && typeof error === "object" && "code" in error && error.code === "gateway_cancelled") return "provider_cancelled";
  if (error instanceof Error && (error.name === "APIConnectionTimeoutError" || error.constructor.name === "APIConnectionTimeoutError" || /timeout|timed out/i.test(error.message))) return "provider_timeout";
  if (error instanceof Error && /rate limit/i.test(error.message)) return "provider_rate_limited";
  return "provider_failure";
}
