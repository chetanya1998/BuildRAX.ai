import { describe, expect, it } from "vitest";
import { createNode } from "./factory";
import { validateConnection } from "./compatibility";

describe("connector compatibility", () => {
  it("accepts a client-to-network boundary", () => {
    expect(validateConnection(createNode("browser", "a", "Browser", 0, 0), createNode("api-gateway", "b", "Gateway", 0, 0)).valid).toBe(true);
  });

  it("rejects a direct client-to-data dependency", () => {
    const result = validateConnection(createNode("browser", "a", "Browser", 0, 0), createNode("relational-database", "b", "Database", 0, 0));
    expect(result.valid).toBe(false);
    expect(result.reason).toMatch(/do not normally connect/i);
  });

  it("allows databases to feed change data capture while keeping general data-to-messaging checks", () => {
    const database = createNode("relational-database", "db", "Database", 0, 0);
    expect(validateConnection(database, createNode("cdc-capture", "cdc", "CDC", 0, 0)).valid).toBe(true);
    expect(validateConnection(database, createNode("queue", "queue", "Queue", 0, 0)).valid).toBe(false);
  });

  it("accepts trusted event ingestion paths", () => {
    expect(validateConnection(createNode("api-gateway", "gateway", "Gateway", 0, 0), createNode("event-broker", "events", "Events", 0, 0)).valid).toBe(true);
    expect(validateConnection(createNode("external-client", "producer", "Producer", 0, 0), createNode("event-stream", "stream", "Stream", 0, 0)).valid).toBe(true);
  });
});
