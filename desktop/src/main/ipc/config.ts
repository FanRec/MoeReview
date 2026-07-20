// desktop/src/main/ipc/config.ts
import { ipcMain, app } from "electron";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promises as fs } from "node:fs";
import {
  detectAgents,
  getAgentConfigPath,
  getClaudeConfigPath,
} from "../mcp/detector";
import { writeClaudeMcpConfig, readClaudeConfig } from "../mcp/claude";
import { writeClaudeCliMcpConfig, readClaudeCliConfig } from "../mcp/claude-cli";
import { writeCodexMcpConfig, readCodexConfig } from "../mcp/codex";
import { writeCursorMcpConfig, readCursorConfig } from "../mcp/cursor";
import { writeTraeMcpConfig, readTraeConfig } from "../mcp/trae";
import { resolveMcpAdapterPath, resolveBundledNodePath } from "../paths";
import { getHubUrl } from "../hub-bridge";
import type { WriteResult } from "../mcp/types";

export function registerConfigIpc(): void {
  ipcMain.handle("config:detectAgents", () => detectAgents());

  // 通用写入:根据 agentId 调对应 writer
  ipcMain.handle(
    "config:writeAgent",
    async (_evt, agentId: string): Promise<WriteResult> => {
      const adapterPath = resolveMcpAdapterPath();
      const nodePath = resolveBundledNodePath();
      let hubUrl: string | undefined;
      try {
        hubUrl = getHubUrl();
      } catch {
        hubUrl = undefined;
      }

      const configPath = getAgentConfigPath(agentId);
      if (!configPath) {
        return { ok: false, error: `未知 agentId: ${agentId}` };
      }

      switch (agentId) {
        case "claude-desktop":
          return writeClaudeMcpConfig(configPath, adapterPath, hubUrl, nodePath);
        case "claude-cli":
          return writeClaudeCliMcpConfig(configPath, adapterPath, hubUrl, nodePath);
        case "codex":
          return writeCodexMcpConfig(configPath, adapterPath, hubUrl, nodePath);
        case "cursor":
          return writeCursorMcpConfig(configPath, adapterPath, hubUrl, nodePath);
        case "trae":
          return writeTraeMcpConfig(configPath, adapterPath, hubUrl, nodePath);
        default:
          return { ok: false, error: `不支持的 agentId: ${agentId}` };
      }
    },
  );

  // 向后兼容:旧前端用 config:writeClaude(只写 Claude Desktop)
  ipcMain.handle("config:writeClaude", async () => {
    const adapterPath = resolveMcpAdapterPath();
    const nodePath = resolveBundledNodePath();
    let hubUrl: string | undefined;
    try {
      hubUrl = getHubUrl();
    } catch {
      hubUrl = undefined;
    }
    return writeClaudeMcpConfig(getClaudeConfigPath(), adapterPath, hubUrl, nodePath);
  });

  ipcMain.handle("config:getAdapterPath", () => resolveMcpAdapterPath());
  ipcMain.handle("config:getNodePath", () => resolveBundledNodePath());

  ipcMain.handle("config:readClaude", async () => {
    return readClaudeConfig(getClaudeConfigPath());
  });

  ipcMain.handle("config:readAgent", async (_evt, agentId: string) => {
    const configPath = getAgentConfigPath(agentId);
    if (!configPath) return null;
    switch (agentId) {
      case "claude-desktop":
        return readClaudeConfig(configPath);
      case "claude-cli":
        return readClaudeCliConfig(configPath);
      case "codex":
        return readCodexConfig(configPath);
      case "cursor":
        return readCursorConfig(configPath);
      case "trae":
        return readTraeConfig(configPath);
      default:
        return null;
    }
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
