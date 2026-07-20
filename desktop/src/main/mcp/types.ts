// desktop/src/main/mcp/types.ts
export type AgentKind = "claude-desktop" | "claude-cli" | "codex" | "cursor" | "trae";

export interface DetectedAgent {
  id: string;
  kind: AgentKind;
  name: string;
  configPath: string;
  installed: boolean;
}

export interface WriteResult {
  ok: boolean;
  configPath?: string;
  backupPath?: string;
  error?: string;
}

export interface ClaudeConfig {
  mcpServers?: Record<string, unknown>;
  [key: string]: unknown;
}
