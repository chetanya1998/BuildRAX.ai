import { afterEach, describe, expect, it, vi } from "vitest";
import { rankGenerationModels } from "./model-routing";
import type { AIProviderConfig } from "./provider-config";

const config: AIProviderConfig = { id: "openrouter", model: "test-free-model", apiKey: "fixture" };
const candidates = [{ choice: "nemotron", config }, { choice: "gemma-fast", config }];
const input = { prompt: "Design a booking app with a catalog and a database." };

function rankedAnswer(choice: string, confidence: number, probabilities: object) {
  return Response.json({ model: "jev-latest", answers: { model: { type: "choice", choice, confidence, probabilities } }, usage: { input_tokens: 1, output_tokens: 1 } });
}

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Auto model routing", () => {
  it("asks Jev only after admission and uses its confident allow-listed choice", async () => {
    vi.stubEnv("TYPESAFE_API_KEY", "fixture-jev");
    const admit = vi.fn().mockResolvedValue(undefined);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(rankedAnswer("nemotron", .9, { nemotron: .95, "gemma-fast": .05 }));
    vi.stubGlobal("fetch", fetcher);
    expect((await rankGenerationModels(candidates, input, admit))[0].choice).toBe("nemotron");
    expect(admit).toHaveBeenCalledBefore(fetcher);
    expect(fetcher.mock.calls[0][0]).toBe("https://api.typesafe.ai/v1/systemone");
    const payload = JSON.parse(fetcher.mock.calls[0][1]?.body as string);
    expect(Object.keys(payload.questions.model.criteria).sort()).toEqual(["gemma-fast", "nemotron"]);
  });

  it("uses local routing for invalid choices, low confidence, and confidential prompts", async () => {
    vi.stubEnv("TYPESAFE_API_KEY", "fixture-jev");
    const admit = vi.fn().mockResolvedValue(undefined);
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(rankedAnswer("claude", .9, { claude: .95, "gemma-fast": .05 }))
      .mockResolvedValueOnce(rankedAnswer("nemotron", .35, { nemotron: .6, "gemma-fast": .4 }));
    vi.stubGlobal("fetch", fetcher);
    for (const request of [input, input, { ...input, dataSensitivity: "confidential" as const }]) {
      expect((await rankGenerationModels(candidates, request, admit))[0].choice).toBe("gemma-fast");
    }
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(admit).toHaveBeenCalledTimes(2);
  });
});
