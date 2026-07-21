// desktop/src/preload/index.d.ts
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
  error?: string;
  backupPath?: string;
}

export interface WindowControls {
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  isMaximized: () => Promise<boolean>;
  close: () => Promise<void>;
  /** 最大化状态变化通知(主进程 → renderer) */
  onMaximizeChange: (cb: (isMaximized: boolean) => void) => () => void;
}

export interface MoereviewDesktopAPI {
  getHubUrl(): Promise<string>;
  isFirstLaunch(): Promise<boolean>;
  markLaunched(): Promise<void>;
  config: {
    detectAgents(): Promise<DetectedAgent[]>;
    writeAgentConfig(agentId: string): Promise<WriteResult>;
    writeClaudeConfig(): Promise<WriteResult>;
    getAdapterPath(): Promise<string>;
    readClaudeConfig(): Promise<unknown | null>;
    readAgentConfig(agentId: string): Promise<unknown | null>;
  };
  windowControls: WindowControls;
}

declare global {
  interface Window {
    moereviewDesktop: MoereviewDesktopAPI;
  }
}
