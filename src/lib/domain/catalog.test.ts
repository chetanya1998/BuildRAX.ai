import { expect, it } from "vitest";
import { architectureIRFromDiagram } from "@/lib/architecture-ir/snapshot";
import { validateArchitectureIR } from "@/lib/architecture-ir/validator";
import { catalogByType, nodeCatalog } from "./catalog";
import { createDiagram, createNode } from "./factory";
import { diagramSchema } from "./schema";

it("creates and exports a typed canvas node for every library entry", () => {
  expect(nodeCatalog).toHaveLength(78);
  expect(catalogByType.size).toBe(nodeCatalog.length);
  const nodes = nodeCatalog.map((item, index) => {
    const node = createNode(item.semanticType, item.semanticType, item.name, index * 12, 0);
    expect(node.semanticType).toBe(item.semanticType);
    expect(node.category).toBe(item.category);
    expect(node.ports[0].protocols).toEqual(item.defaultProtocols);
    return node;
  });
  const diagram = diagramSchema.parse(createDiagram("Component library check", nodes));
  const ir = architectureIRFromDiagram(diagram);
  expect(ir.components).toHaveLength(nodeCatalog.length);
  expect(validateArchitectureIR(ir).errors).toEqual([]);
});
