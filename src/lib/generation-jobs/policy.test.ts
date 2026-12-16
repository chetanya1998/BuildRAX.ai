import { afterEach, describe, expect, it, vi } from "vitest";
import { generationCandidates, generationModeFor, localFreeCandidates } from "./policy";

const guest = { kind: "guest", subjectKey: "guest", userId: null, workspaceId: null } as const;
const user = { kind: "user", subjectKey: "account", userId: "account", workspaceId: null } as const;

afterEach(() => vi.unstubAllEnvs());

describe("generation release policy", () => {
  it("keeps anonymous and template generation deterministic even with live AI enabled", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("AI_PROVIDER_ENABLED", "true");
    vi.stubEnv("OPENAI_API_KEY", "fixture");
    expect(generationModeFor(guest, "auto")).toBe("deterministic");
    expect(() => generationModeFor(guest, "provider")).toThrow("Sign in");
    expect(generationModeFor(user, "auto", "event-driven")).toBe("deterministic");
    expect(generationModeFor(user, "auto")).toBe("provider");
  });

  it("requires the production kill switch to be enabled even when a key is configured", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("AI_PROVIDER_ENABLED", "false");
    vi.stubEnv("OPENAI_API_KEY", "fixture");
    expect(generationModeFor(user, "auto")).toBe("deterministic");
    expect(() => generationModeFor(user, "provider")).toThrow("temporarily unavailable");
  });

  it("requires the selected OpenRouter key and preserves production and guest admission", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("AI_PROVIDER", "openrouter");
    vi.stubEnv("OPENAI_API_KEY", "fixture-openai");
    vi.stubEnv("OPENROUTER_API_KEY", "");
    vi.stubEnv("AI_PROVIDER_ENABLED", "true");
    expect(generationModeFor(user, "auto")).toBe("deterministic");
    vi.stubEnv("OPENROUTER_API_KEY", "fixture-router");
    expect(generationModeFor(user, "auto")).toBe("provider");
    expect(generationModeFor(guest, "auto")).toBe("deterministic");
    vi.stubEnv("AI_PROVIDER_ENABLED", "false");
    expect(() => generationModeFor(user, "provider")).toThrow("temporarily unavailable");
  });

  it("keeps local Auto on free routes and respects manual model selection", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "fixture-router");
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture-claude");
    vi.stubEnv("AI_AUTO_ALLOW_CLAUDE", "true");
    const routes = localFreeCandidates("auto");
    expect(routes.map(r => r.choice)).toEqual(["nemotron", "free-pool", "gemma-fast"]);
    expect(routes[2].config).toMatchObject({id:"openrouter", model:"google/gemma-4-26b-a4b-it:free", freeFormat:"json_object"});
    expect(routes[1].config).toMatchObject({id:"openrouter", model:"openrouter/free", freeFormat:"json_schema"});
    expect(localFreeCandidates("gemma-fast")).toEqual(generationCandidates("gemma-fast"));
    expect(localFreeCandidates("claude")).toEqual([]);
    vi.stubEnv("OPENROUTER_API_KEY", "");
    expect(localFreeCandidates("auto")).toEqual([]);
  });

  it("keeps direct Groq independent of OpenRouter and includes it once in Auto", () => {
    vi.stubEnv("GROQ_API_KEY","fixture-groq");
    vi.stubEnv("OPENROUTER_API_KEY","fixture-router");
    expect(localFreeCandidates("auto").map(r=>r.choice)).toEqual(["nemotron","groq","free-pool"]);
    const direct = localFreeCandidates("groq");
    expect(direct).toMatchObject([{choice:"groq",config:{id:"groq",model:"openai/gpt-oss-120b"}}]);
    vi.stubEnv("OPENROUTER_API_KEY","");
    expect(localFreeCandidates("auto")).toEqual(direct);
    vi.stubEnv("GROQ_API_KEY","");
    expect(localFreeCandidates("groq")).toEqual([]);
  });

  it("offers Claude independently and keeps Auto free until paid routing is enabled", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "fixture-router");
    vi.stubEnv("ANTHROPIC_API_KEY", "fixture-claude");
    vi.stubEnv("AI_AUTO_ALLOW_CLAUDE", "false");
    expect(generationCandidates("auto").map(({ config }) => config.model)).toEqual(expect.arrayContaining(["nvidia/nemotron-3.5-super-vl:free"]));
    expect(generationCandidates("auto").every(({ config }) => config.model.endsWith(":free"))).toBe(true);
    expect(generationModeFor(user, "auto", "event-driven", "claude")).toBe("provider");
    expect(() => generationModeFor(guest, "auto", "event-driven", "claude")).toThrow("Sign in");
    expect(generationModeFor(user, "auto", undefined, "basic")).toBe("deterministic");
    vi.stubEnv("AI_AUTO_ALLOW_CLAUDE", "true");
    expect(generationCandidates("auto")).toContainEqual(expect.objectContaining({ choice: "claude", config: expect.objectContaining({ id: "anthropic" }) }));
  });
});
