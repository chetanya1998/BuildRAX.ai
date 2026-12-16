import { z } from "zod";

export const groqModel = { id:"groq", label:"Groq · GPT-OSS 120B", model:"openai/gpt-oss-120b" } as const;
export const claudeModel = { id: "claude", label: "Claude Sonnet 5.5", model: "claude-sonnet-5-5" } as const;

export const freeGenerationModels = [
  { id: "nemotron", label: "Nemotron 3.5 Super", model: "nvidia/nemotron-3.5-super-vl:free", format: "json_schema" },
  { id: "gemma", label: "Gemma 4 31B", model: "google/gemma-4-31b-it:free", format: "json_object" },
  { id: "gemma-fast", label: "Gemma 4 26B", model: "google/gemma-4-26b-a4b-it:free", format: "json_object" },
] as const;

export const generationModelSchema = z.enum(["auto", "basic", claudeModel.id, groqModel.id, ...freeGenerationModels.map(({ id }) => id)]);
export type GenerationModel = z.infer<typeof generationModelSchema>;

export type GenerationModelAvailability = { groq?: boolean; guestFree?: boolean; localGuest?: boolean; openrouter: boolean; claude: boolean; paidAuto: boolean };

export function generationModelLabel(choice: GenerationModel) {
  if (choice === groqModel.id) return groqModel.label;
  if (choice === "basic") return "Basic draft";
  if (choice === "auto") return "Auto";
  if (choice === "claude") return "Claude";
  return freeGenerationModels.find(({ id }) => id === choice)?.label ?? "Auto";
}
