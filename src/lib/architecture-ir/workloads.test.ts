import { expect, it } from "vitest";
import { briefs } from "../../../tests/workload-prompts";
import { buildInputTraceability } from "@/lib/intelligence/input";
import { detailedDiagram } from "@/lib/domain/detailed-diagram";
import { buildFlowPreview } from "@/lib/domain/flow-preview";
import { compileArchitectureRequest } from "./compiler";
import { architectureIRFromDiagram } from "./snapshot";
import { validateArchitectureIR } from "./validator";

const expected = ["redirect-resolver", "dispatch-engine", "video-transcoder", "auction-engine", "isolated-runner"];
it.each(briefs.map((prompt, i) => ({ prompt, type: expected[i] })))("generates a connected $type workload with two walkthroughs", ({ prompt, type }) => {
  const { ir, diagram } = compileArchitectureRequest({ prompt });
  expect(buildInputTraceability({ prompt }).requirements.items.length).toBeGreaterThan(6);
  expect(diagram.nodes.some((node) => node.semanticType === type)).toBe(true);
  const detailed = detailedDiagram(diagram);
  expect(detailed.nodes).toHaveLength(2 * diagram.nodes.length);
  for (const view of [diagram, detailed]) {
    const validation = validateArchitectureIR(architectureIRFromDiagram(view, ir));
    expect(validation.errors).toEqual([]);
    const preview = buildFlowPreview(view);
    expect(preview.covered).toBe(view.nodes.length);
    expect(preview.steps.filter((step) => step.arc)).toHaveLength(view.connectors.length);
  }
});
