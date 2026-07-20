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

export interface WindowControls {
  minimize: () => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  isMaximized: () => Promise<boolean>;
  close: () => Promise<void>;
  /** 最大化状态变化通知(主进程 → renderer) */
  onMaximizeChange: (cb: (isMaximized: boolean) => void) => () => void;
}

const api = {
  getHubUrl: (): Promise<string> => ipcRenderer.invoke("hub:getUrl"),
  isFirstLaunch: (): Promise<boolean> => ipcRenderer.invoke("app:isFirstLaunch"),
  markLaunched: (): Promise<void> => ipcRenderer.invoke("app:markLaunched"),
  config: {
    detectAgents: (): Promise<DetectedAgent[]> =>
      ipcRenderer.invoke("config:detectAgents"),
    writeAgentConfig: (agentId: string): Promise<WriteResult> =>
      ipcRenderer.invoke("config:writeAgent", agentId),
    writeClaudeConfig: (): Promise<WriteResult> =>
      ipcRenderer.invoke("config:writeClaude"),
    getAdapterPath: (): Promise<string> =>
      ipcRenderer.invoke("config:getAdapterPath"),
    readClaudeConfig: (): Promise<unknown | null> =>
      ipcRenderer.invoke("config:readClaude"),
    readAgentConfig: (agentId: string): Promise<unknown | null> =>
      ipcRenderer.invoke("config:readAgent", agentId),
  },
  windowControls: {
    minimize: (): Promise<void> => ipcRenderer.invoke("window:minimize"),
    toggleMaximize: (): Promise<boolean> =>
      ipcRenderer.invoke("window:toggleMaximize"),
    isMaximized: (): Promise<boolean> => ipcRenderer.invoke("window:isMaximized"),
    close: (): Promise<void> => ipcRenderer.invoke("window:close"),
    onMaximizeChange: (cb: (isMaximized: boolean) => void): (() => void) => {
      const listener = (_e: unknown, isMaximized: boolean): void => cb(isMaximized);
      ipcRenderer.on("window:maximizeChange", listener);
      return () => ipcRenderer.removeListener("window:maximizeChange", listener);
    },
  } satisfies WindowControls,
};

contextBridge.exposeInMainWorld("moereviewDesktop", api);
