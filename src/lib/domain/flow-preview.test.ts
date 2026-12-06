import { describe, expect, it } from "vitest";
import { createConnector, createNode } from "./factory";
import { buildFlowPreview, describeExchange } from "./flow-preview";

const node = (id: string) => createNode("backend-service", id, id, 0, 0);

describe("architecture flow preview", () => {
  it("walks branches and reports each modeled output", () => {
    const trace = buildFlowPreview({
      nodes: ["client", "api", "store", "queue", "unused"].map(node),
      connectors: [
        createConnector("request", "client", "api", "http-rest"),
        createConnector("storage", "api", "store", "database-read-write"),
        createConnector("enqueue", "api", "queue", "async-message"),
      ],
    }, "client");
    expect(trace.steps.map(({ to }) => to.id)).toEqual(["client", "api", "store", "queue"]);
    expect(trace.covered).toBe(4);
    expect(trace.outcomes.map(([arrival]) => describeExchange(arrival)?.output)).toEqual([
      "The information the sender asked for, or confirmation that it was saved.",
      "The work is available for another part of the system to pick up.",
    ]);
  });

  it("covers disconnected components and limits cycles to one traversal per connector", () => {
    const trace = buildFlowPreview({
      nodes: ["a", "b", "unconnected"].map(node),
      connectors: [
        createConnector("ab", "a", "b", "control-plane"),
        createConnector("ba", "b", "a", "control-plane"),
        createConnector("missing", "b", "missing", "http-rest"),
      ],
    });
    expect(trace.covered).toBe(3);
    expect(trace.steps.filter((step) => step.arc).map((step) => step.arc?.connector.id)).toEqual(["ab", "ba"]);
    expect(trace.steps.find((step) => step.arc?.connector.id === "ba")?.revisit).toBe(true);
    expect(trace.outcomes.map((arrivals) => arrivals[0].to.id)).toEqual(["unconnected"]);
  });

  it("follows a two-way connector from its reverse side when the entry requires it", () => {
    const trace = buildFlowPreview({
      nodes: ["first", "second"].map(node),
      connectors: [{ ...createConnector("both", "first", "second", "websocket", "Send a notification"), direction: "bidirectional" }],
    }, "second");
    expect(trace.steps).toHaveLength(2);
    expect(trace.steps[1].arc).toMatchObject({ reverse: true, from: { id: "second" }, to: { id: "first" } });
    expect(describeExchange(trace.steps[1])).toMatchObject({ explanation: "second sends first a live update over an open connection.", purpose: "" });
    expect(trace.outcomes).toEqual([]);
  });
});
