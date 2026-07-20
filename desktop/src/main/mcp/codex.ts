// desktop/src/main/mcp/codex.ts
// Codex(Desktop + CLI 共用)配置写入:`~/.codex/config.toml` 的 [mcp_servers.moereview] 段
// 用 @iarna/toml 解析 + 序列化,保留用户已有的其他配置
import { promises as fs, existsSync } from "node:fs";
import { dirname } from "node:path";
import { parse, stringify } from "@iarna/toml";
import type { WriteResult } from "./types";

interface CodexMcpServer {
  command: string;
  args?: string[];
  env?: Record<string, string>;
}

interface CodexConfig {
  mcp_servers?: Record<string, CodexMcpServer>;
  [key: string]: unknown;
}

export async function writeCodexMcpConfig(
  configPath: string,
  adapterPath: string,
  hubUrl?: string,
  nodePath: string = "node",
): Promise<WriteResult> {
  let backupPath: string | undefined;
  try {
    let config: CodexConfig = {};
    if (existsSync(configPath)) {
      const raw = await fs.readFile(configPath, "utf-8");
      config = parse(raw) as unknown as CodexConfig;
      backupPath = configPath + ".moereview.bak";
      await fs.copyFile(configPath, backupPath);
    }

    config.mcp_servers = config.mcp_servers ?? {};
    config.mcp_servers.moereview = {
      command: nodePath,
      args: [adapterPath],
      ...(hubUrl ? { env: { MOEREVIEW_HUB_URL: hubUrl } } : {}),
    };

    await fs.mkdir(dirname(configPath), { recursive: true });
    const tmpPath = configPath + ".tmp";
    await fs.writeFile(tmpPath, stringify(config as unknown as Record<string, unknown>), "utf-8");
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

export async function readCodexConfig(
  configPath: string,
): Promise<CodexConfig | null> {
  if (!existsSync(configPath)) return null;
  const raw = await fs.readFile(configPath, "utf-8");
  return parse(raw) as unknown as CodexConfig;
}
