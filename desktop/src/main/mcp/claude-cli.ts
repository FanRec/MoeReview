// desktop/src/main/mcp/claude-cli.ts
// Claude CLI 配置写入:`~/.claude.json` 的 mcpServers 字段
// 格式与 Claude Desktop 相同,都是 JSON + mcpServers
import { promises as fs, existsSync } from "node:fs";
import { dirname } from "node:path";
import type { ClaudeConfig, WriteResult } from "./types";

export async function writeClaudeCliMcpConfig(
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

export async function readClaudeCliConfig(
  configPath: string,
): Promise<ClaudeConfig | null> {
  if (!existsSync(configPath)) return null;
  const raw = await fs.readFile(configPath, "utf-8");
  return JSON.parse(raw) as ClaudeConfig;
}
