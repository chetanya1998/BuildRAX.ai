import "server-only";
import { groqModel, claudeModel, freeGenerationModels, type GenerationModel } from "./model-catalog";

export type AIProviderConfig = {
  id: "openai" | "openrouter" | "anthropic" | "groq";
  model: string;
  apiKey: string;
  freeFormat?: "json_schema" | "json_object";
};

export function selectedAIProvider(choice: Exclude<GenerationModel, "auto" | "basic">): AIProviderConfig | undefined {
  if (choice === groqModel.id) {
    const apiKey = process.env.GROQ_API_KEY?.trim();
    if (apiKey) return { id: "groq", apiKey, model: groqModel.model, freeFormat: "json_schema" };
    return;
  }
  if (choice === "claude") {
    const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
    if (apiKey) return { id: "anthropic", apiKey, model: process.env.ANTHROPIC_MODEL?.trim() || claudeModel.model };
    return;
  }
  const entry = freeGenerationModels.find(({ id }) => id === choice);
  const apiKey = process.env.OPENROUTER_API_KEY?.trim();
  if (entry && apiKey) return { id: "openrouter", apiKey, model: entry.model, freeFormat: entry.format };
}

export function configuredAIProvider(): AIProviderConfig | undefined {
  if (process.env.AI_PROVIDER === "anthropic") return selectedAIProvider("claude");
  if (process.env.AI_PROVIDER === "openrouter") {
    const apiKey = process.env.OPENROUTER_API_KEY?.trim();
    if (!apiKey) return;
    return { id: "openrouter", apiKey, model: process.env.OPENROUTER_MODEL?.trim() || "openai/gpt-5.4-mini" };
  }
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return;
  return { id: "openai", apiKey, model: process.env.OPENAI_MODEL || "gpt-5.4-mini-2026-03-17" };
}
