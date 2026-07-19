// desktop/src/main/ipc/config.ts
import { ipcMain, app } from "electron";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promises as fs } from "node:fs";
import { detectAgents, getClaudeConfigPath } from "../mcp/detector";
import { writeClaudeMcpConfig, readClaudeConfig } from "../mcp/claude";
import { resolveMcpAdapterPath } from "../paths";
import { getHubUrl } from "../hub-bridge";

export function registerConfigIpc(): void {
  ipcMain.handle("config:detectAgents", () => detectAgents());

  ipcMain.handle("config:writeClaude", async () => {
    const adapterPath = resolveMcpAdapterPath();
    let hubUrl: string | undefined;
    try {
      hubUrl = getHubUrl();
    } catch {
      hubUrl = undefined;
    }
    return writeClaudeMcpConfig(getClaudeConfigPath(), adapterPath, hubUrl);
  });

  ipcMain.handle("config:getAdapterPath", () => resolveMcpAdapterPath());

  ipcMain.handle("config:readClaude", async () => {
    return readClaudeConfig(getClaudeConfigPath());
  });

  ipcMain.handle("hub:getUrl", () => {
    try {
      return getHubUrl();
    } catch {
      return null;
    }
  });

  ipcMain.handle("app:isFirstLaunch", () => {
    const flagFile = join(app.getPath("userData"), ".launched");
    return !existsSync(flagFile);
  });

  ipcMain.handle("app:markLaunched", async () => {
    const flagFile = join(app.getPath("userData"), ".launched");
    await fs.writeFile(flagFile, "1", "utf-8");
  });
}
