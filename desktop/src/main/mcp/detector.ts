// desktop/src/main/mcp/detector.ts
import { app } from "electron";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import type { AgentKind, DetectedAgent } from "./types";

export function getClaudeDesktopConfigPath(): string {
  switch (process.platform) {
    case "win32":
      return join(app.getPath("appData"), "Claude", "claude_desktop_config.json");
    case "darwin":
      return join(homedir(), "Library", "Application Support", "Claude", "claude_desktop_config.json");
    case "linux":
      return join(homedir(), ".config", "Claude", "claude_desktop_config.json");
    default:
      return join(app.getPath("appData"), "Claude", "claude_desktop_config.json");
  }
}

export function getClaudeCliConfigPath(): string {
  return join(homedir(), ".claude.json");
}

export function getCodexConfigPath(): string {
  return join(homedir(), ".codex", "config.toml");
}

export function getCursorConfigPath(): string {
  return join(homedir(), ".cursor", "mcp.json");
}

export function getTraeConfigPath(): string {
  return join(homedir(), ".trae", "mcp.json");
}

const AGENT_REGISTRY: ReadonlyArray<{
  id: string;
  kind: AgentKind;
  name: string;
  getPath: () => string;
}> = [
  {
    id: "claude-desktop",
    kind: "claude-desktop",
    name: "Claude Desktop",
    getPath: getClaudeDesktopConfigPath,
  },
  {
    id: "claude-cli",
    kind: "claude-cli",
    name: "Claude CLI",
    getPath: getClaudeCliConfigPath,
  },
  {
    id: "codex",
    kind: "codex",
    name: "Codex (Desktop + CLI)",
    getPath: getCodexConfigPath,
  },
  {
    id: "cursor",
    kind: "cursor",
    name: "Cursor",
    getPath: getCursorConfigPath,
  },
  {
    id: "trae",
    kind: "trae",
    name: "Trae",
    getPath: getTraeConfigPath,
  },
];

export function detectAgents(): DetectedAgent[] {
  return AGENT_REGISTRY.map((entry) => {
    const configPath = entry.getPath();
    return {
      id: entry.id,
      kind: entry.kind,
      name: entry.name,
      configPath,
      installed: existsSync(configPath),
    };
  });
}

export function getAgentConfigPath(id: string): string | null {
  const entry = AGENT_REGISTRY.find((agent) => agent.id === id);
  return entry ? entry.getPath() : null;
}

// 向后兼容:旧代码用 getClaudeConfigPath
export function getClaudeConfigPath(): string {
  return getClaudeDesktopConfigPath();
}
