// desktop/src/preload/index.ts
import { contextBridge, ipcRenderer } from "electron";

export interface DetectedAgent {
  id: string;
  kind: "claude-desktop" | "claude-cli" | "codex";
  name: string;
  configPath: string;
  installed: boolean;
}

export interface WriteResult {
  ok: boolean;
  configPath?: string;
  error?: string;
  backupPath?: string;
}

const api = {
  getHubUrl: (): Promise<string> => ipcRenderer.invoke("hub:getUrl"),
  isFirstLaunch: (): Promise<boolean> => ipcRenderer.invoke("app:isFirstLaunch"),
  markLaunched: (): Promise<void> => ipcRenderer.invoke("app:markLaunched"),
  config: {
    detectAgents: (): Promise<DetectedAgent[]> =>
      ipcRenderer.invoke("config:detectAgents"),
    // 通用:根据 agentId 写入对应客户端
    writeAgentConfig: (agentId: string): Promise<WriteResult> =>
      ipcRenderer.invoke("config:writeAgent", agentId),
    // 向后兼容:旧用法,只写 Claude Desktop
    writeClaudeConfig: (): Promise<WriteResult> =>
      ipcRenderer.invoke("config:writeClaude"),
    getAdapterPath: (): Promise<string> =>
      ipcRenderer.invoke("config:getAdapterPath"),
    readClaudeConfig: (): Promise<unknown | null> =>
      ipcRenderer.invoke("config:readClaude"),
    readAgentConfig: (agentId: string): Promise<unknown | null> =>
      ipcRenderer.invoke("config:readAgent", agentId),
  },
};

contextBridge.exposeInMainWorld("moereviewDesktop", api);
