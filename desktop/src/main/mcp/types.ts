// desktop/src/main/mcp/types.ts
export interface DetectedAgent {
  id: string;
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
