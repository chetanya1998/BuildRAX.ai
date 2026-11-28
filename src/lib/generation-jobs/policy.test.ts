import { afterEach, describe, expect, it, vi } from "vitest";
import { generationModeFor } from "./policy";

const guest = { kind: "guest", subjectKey: "guest", userId: null, workspaceId: null } as const;
const user = { kind: "user", subjectKey: "account", userId: "account", workspaceId: null } as const;

afterEach(() => vi.unstubAllEnvs());

describe("generation release policy", () => {
  it("keeps anonymous and template generation deterministic even with live AI enabled", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AI_PROVIDER_ENABLED", "true");
    vi.stubEnv("OPENAI_API_KEY", "fixture");
    expect(generationModeFor(guest, "auto")).toBe("deterministic");
    expect(() => generationModeFor(guest, "provider")).toThrow("Sign in");
    expect(generationModeFor(user, "auto", "event-driven")).toBe("deterministic");
    expect(generationModeFor(user, "auto")).toBe("provider");
  });

  it("requires the production kill switch to be enabled even when a key is configured", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AI_PROVIDER_ENABLED", "false");
    vi.stubEnv("OPENAI_API_KEY", "fixture");
    expect(generationModeFor(user, "auto")).toBe("deterministic");
    expect(() => generationModeFor(user, "provider")).toThrow("temporarily unavailable");
  });
});
