"use client";

import { Cable, Copy, Download } from "lucide-react";
import { useState } from "react";
import { downloadText } from "@/lib/domain/export";
import { captureProductEvent } from "@/lib/analytics/product";
import { createArchitectureMcpServer, mcpAgents, mcpSetup, type McpAgent, type McpShell } from "@/lib/mcp/architecture-server";
import styles from "./editor.module.css";

type Props = {
  diagramId: string;
  version: number;
  getSnapshot: () => Parameters<typeof createArchitectureMcpServer>[0] | Promise<Parameters<typeof createArchitectureMcpServer>[0]>;
};

export function AgentConnection({ diagramId, version, getSnapshot }: Props) {
  const [agent, setAgent] = useState<McpAgent>("claude");
  const [shell, setShell] = useState<McpShell>("posix");
  const [filePath, setFilePath] = useState("");
  const [message, setMessage] = useState("");
  const [downloading, setDownloading] = useState(false);
  const server = "buildrax-" + diagramId.replace(/[^a-z0-9]/gi, "").slice(0, 8).toLowerCase();
  const fileName = server + "-v" + version + "-mcp.mjs";
  const cli = agent === "claude" || agent === "codex";
  const enteredPath = filePath.trim();
  const path = enteredPath || (cli ? "~/Downloads/" + fileName : "/absolute/path/to/" + fileName);
  const windowsPath = /^(?:[a-z]:[\\/]|\\\\)/i.test(enteredPath);
  const canCopySetup = !enteredPath ? cli : !/[\r\n\t]/.test(enteredPath) && (enteredPath.startsWith("/") || (windowsPath && (!cli || shell === "powershell")) || (cli && enteredPath.startsWith("~/")));
  const { instruction, config } = mcpSetup(agent, server, path, shell);

  async function copy(value: string, confirmation: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(confirmation);
    } catch {
      setMessage("Select and copy the text manually.");
    }
  }

  async function download() {
    setDownloading(true);
    try {
      downloadText(createArchitectureMcpServer(await getSnapshot()), fileName, "text/javascript");
      captureProductEvent("mcp_exported");
      setMessage("MCP server downloaded.");
    } catch {
      setMessage("This architecture could not be exported. Try the implementation brief.");
    } finally { setDownloading(false); }
  }

  return <details className={styles.agentConnection}>
    <summary><Cable size={17} aria-hidden="true" /><strong>Connect a coding agent</strong></summary>
    <p>Give your agent read-only access to this version’s architecture, implementation brief, and notes through MCP.</p>
    <label className={styles.field}><span>Coding agent</span><select value={agent} onChange={(event) => { setAgent(event.target.value as McpAgent); setMessage(""); }}>
      {Object.entries(mcpAgents).map(([id, client]) => <option key={id} value={id}>{client.name}</option>)}
    </select></label>
    <ol className={styles.agentSteps}>
      <li>
        <p>Download the server file. It runs locally with Node.js and contains a copy of this architecture and its notes.</p>
        <button className={styles.topButton} onClick={() => void download()} disabled={downloading}><Download size={15} /> {downloading ? "Preparing MCP server…" : "Download MCP server"}</button>
      </li>
      <li>
        <p>{instruction}</p>
        {cli && <label className={styles.field}><span>Shell</span><select value={shell} onChange={(event) => { setShell(event.target.value as McpShell); setMessage(""); }}><option value="posix">Bash or Zsh</option><option value="powershell">PowerShell</option></select></label>}
        <label className={styles.field}><span>Downloaded file path</span>
          <input value={filePath} onChange={(event) => setFilePath(event.target.value)} placeholder={path} spellCheck={false} />
        </label>
        {!canCopySetup && <p>{cli && windowsPath ? "Select PowerShell to use this Windows path." : "Enter the full path to the downloaded file."}</p>}
        <pre tabIndex={0} aria-label="MCP setup">{config}</pre>
        <button className={styles.topButton} disabled={!canCopySetup} onClick={() => void copy(config, "Setup copied.")}><Copy size={15} /> Copy {cli ? "command" : "configuration"}</button>
      </li>
      <li>
        <p>Ask your agent to call <code>get_architecture</code> from <strong>{server}</strong> before it starts work.</p>
        <button className={styles.topButton} onClick={() => void copy("Use the get_architecture tool from the " + server + " MCP server. Read the brief and diagram before proposing changes.", "Agent prompt copied.")}><Copy size={15} /> Copy agent prompt</button>
      </li>
    </ol>
    <p>To share a newer version, download it and update this connection’s file path.</p>
    <a href={mcpAgents[agent].help} target="_blank" rel="noreferrer">{mcpAgents[agent].name} setup guide</a>
    {message && <p role="status">{message}</p>}
  </details>;
}
