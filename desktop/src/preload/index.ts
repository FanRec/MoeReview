// desktop/src/preload/index.ts
import { contextBridge, ipcRenderer } from "electron";

export interface DetectedAgent {
  id: string;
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
    writeClaudeConfig: (): Promise<WriteResult> =>
      ipcRenderer.invoke("config:writeClaude"),
    getAdapterPath: (): Promise<string> =>
      ipcRenderer.invoke("config:getAdapterPath"),
    readClaudeConfig: (): Promise<unknown | null> =>
      ipcRenderer.invoke("config:readClaude"),
  },
};

contextBridge.exposeInMainWorld("moereviewDesktop", api);
