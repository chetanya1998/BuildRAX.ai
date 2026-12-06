/** @vitest-environment node */
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { createArchitectureMcpServer, mcpSetup } from "./architecture-server";

describe("architecture MCP server", () => {
  it("negotiates a stdio connection and serves only snapshot data", () => {
    const notes = "A note with quotes, line breaks, and literal JavaScript\n\${plainText}";
    const script = createArchitectureMcpServer({ brief: "# Fixture architecture", architecture: '{"nodes":[]}', notes });
    const messages = [
      { id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } },
      { method: "notifications/initialized" },
      { id: 2, method: "tools/list" },
      { id: 3, method: "tools/call", params: { name: "get_architecture" } },
      { id: 4, method: "tools/call", params: { name: "get_architecture", arguments: { format: "architecture" } } },
      { id: 5, method: "tools/call", params: { name: "get_architecture", arguments: { format: "notes" } } },
      { id: 6, method: "tools/call", params: { name: "get_architecture", arguments: { format: "missing" } } },
      { id: 7, method: "tools/call", params: { name: "write_architecture" } },
    ];
    const result = spawnSync(process.execPath, ["--input-type=module", "--eval", script], {
      input: messages.map((message) => JSON.stringify({ jsonrpc: "2.0", ...message })).join("\n") + "\n",
      encoding: "utf8",
      timeout: 3000,
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    const replies = result.stdout.trim().split("\n").map((line) => JSON.parse(line));
    expect(replies).toHaveLength(7);
    expect(replies[0].result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} } });
    expect(replies[1].result.tools).toEqual([expect.objectContaining({ name: "get_architecture", annotations: expect.objectContaining({ readOnlyHint: true }) })]);
    expect(replies.slice(2, 5).map((reply) => reply.result.content[0].text)).toEqual(["# Fixture architecture", '{"nodes":[]}', notes]);
    expect(replies.slice(5).map((reply) => reply.error.code)).toEqual([-32602, -32602]);
  });

  it("generates commands and settings for each client using the same snapshot path", () => {
    const name = "buildrax-demo";
    const path = "/Documents/Team's canvas.mjs";
    expect(mcpSetup("claude", name, path).config).toContain("claude mcp add --scope local --transport stdio buildrax-demo -- node");
    expect(mcpSetup("codex", name, "~/Downloads/canvas.mjs").config).toBe('codex mcp add buildrax-demo -- node "$HOME"/\'Downloads/canvas.mjs\'');
    expect(JSON.parse(mcpSetup("antigravity", name, path).config).mcpServers[name].args).toEqual([path]);
    expect(JSON.parse(mcpSetup("opencode", name, path).config).mcp[name].command).toEqual(["node", path]);
    expect(mcpSetup("codex", name, "C:\\Team's canvas.mjs", "powershell").config).toBe("codex mcp add buildrax-demo -- node 'C:\\Team''s canvas.mjs'");
  });

  it("rejects requests before initialization and caps incoming messages", () => {
    const script = createArchitectureMcpServer({ brief: "private", architecture: "{}", notes: "" });
    const result = spawnSync(process.execPath, ["--input-type=module", "--eval", script], {
      input: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n' + "a".repeat(70_000) + "\n",
      encoding: "utf8", timeout: 3000,
    });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
    expect(result.stdout.trim().split("\n").map((line) => JSON.parse(line).error.code)).toEqual([-32002, -32600]);
  });
});
