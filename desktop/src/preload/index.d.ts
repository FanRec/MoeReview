// desktop/src/preload/index.d.ts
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

export interface MoereviewDesktopAPI {
  getHubUrl(): Promise<string>;
  isFirstLaunch(): Promise<boolean>;
  markLaunched(): Promise<void>;
  config: {
    detectAgents(): Promise<DetectedAgent[]>;
    writeClaudeConfig(): Promise<WriteResult>;
    getAdapterPath(): Promise<string>;
    readClaudeConfig(): Promise<unknown | null>;
  };
}

declare global {
  interface Window {
    moereviewDesktop: MoereviewDesktopAPI;
  }
}
