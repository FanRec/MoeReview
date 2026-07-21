// desktop/src/main/mcp/types.ts
export type AgentKind = "claude-desktop" | "claude-cli" | "codex" | "cursor" | "trae";

export interface DetectedAgent {
  id: string;
  kind: AgentKind;
  name: string;
  configPath: string;
  /** 程序本身是否已安装(检测 exe/命令/注册表,而非配置文件) */
  installed: boolean;
  /** MCP 配置文件是否已存在(之前已配过 MCP) */
  configured: boolean;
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
