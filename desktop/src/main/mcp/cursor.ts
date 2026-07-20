// desktop/src/main/mcp/cursor.ts
// Cursor IDE MCP 配置写入器
// 配置文件: ~/.cursor/mcp.json
// 格式: JSON, mcpServers 结构(同 Claude Desktop)
import { promises as fs, existsSync } from "node:fs";
import { dirname } from "node:path";
import type { ClaudeConfig, WriteResult } from "./types";

export async function writeCursorMcpConfig(
  configPath: string,
  adapterPath: string,
  hubUrl?: string,
  nodePath: string = "node",
): Promise<WriteResult> {
  let backupPath: string | undefined;
  try {
    let config: ClaudeConfig = {};
    if (existsSync(configPath)) {
      const raw = await fs.readFile(configPath, "utf-8");
      config = JSON.parse(raw) as ClaudeConfig;
      backupPath = configPath + ".moereview.bak";
      await fs.copyFile(configPath, backupPath);
    }

    config.mcpServers = config.mcpServers ?? {};
    config.mcpServers.moereview = {
      command: nodePath,
      args: [adapterPath],
      ...(hubUrl ? { env: { MOEREVIEW_HUB_URL: hubUrl } } : {}),
    };

    await fs.mkdir(dirname(configPath), { recursive: true });
    const tmpPath = configPath + ".tmp";
    await fs.writeFile(tmpPath, JSON.stringify(config, null, 2), "utf-8");
    await fs.rename(tmpPath, configPath);

    return { ok: true, configPath, backupPath };
  } catch (err) {
    return {
      ok: false,
      configPath,
      backupPath,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function readCursorConfig(
  configPath: string,
): Promise<ClaudeConfig | null> {
  if (!existsSync(configPath)) return null;
  const raw = await fs.readFile(configPath, "utf-8");
  return JSON.parse(raw) as ClaudeConfig;
}
