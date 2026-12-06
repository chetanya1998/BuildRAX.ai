import { describe, expect, it } from "vitest";
import { applyArchitectureChange } from "@/lib/domain/change-plan";
import { createConnector, createDiagram, createNode } from "@/lib/domain/factory";
import { compileEditProposal } from "./edit-proposal";

const original = createDiagram("Order system", [createNode("backend-service", "api", "API", 0, 0), createNode("cache", "old-cache", "Old cache", 390, 0)],
  [createConnector("old-link", "api", "old-cache", "cache")]);
const empty = { explanation: "The new cache replaces the old one.", add: [], update: [], remove: [], connect: [], disconnect: [] };

describe("AI architecture edit proposals", () => {
  it("connects a new node by its generated ID and removes edges attached to a deleted node", () => {
    const plan = compileEditProposal(original, {
      ...empty,
      add: [{ key: "new-cache", type: "cache", name: "Shared cache", description: "Stores repeat queries." }],
      remove: ["old-cache"],
      connect: [{ from: "api", to: "new-cache", type: "cache", label: "Look up orders" }],
    });
    const changed = applyArchitectureChange(original, plan);
    expect(changed.nodes.map(({ name }) => name)).toEqual(["API", "Shared cache"]);
    expect(changed.connectors).toHaveLength(1);
    expect(changed.connectors[0]).toMatchObject({ source: "api", target: changed.nodes[1].id });
    expect(original.connectors[0].id).toBe("old-link");
    expect(() => applyArchitectureChange({ ...original, version: original.version + 1 }, plan)).toThrow("The diagram changed");
  });

  it("rejects unknown references and incompatible connections before presenting a change", () => {
    expect(() => compileEditProposal(original, { ...empty, remove: ["missing"] })).toThrow();
    expect(() => compileEditProposal(original, { ...empty, connect: [{ from: "api", to: "api", type: "http-rest", label: "Connect to itself" }] })).toThrow();
  });
});
