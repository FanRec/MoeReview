// desktop/src/main/mcp/detector.ts
import { app } from "electron";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { spawnSync } from "node:child_process";
import type { AgentKind, DetectedAgent } from "./types";

export function getClaudeDesktopConfigPath(): string {
  switch (process.platform) {
    case "win32":
      return join(app.getPath("appData"), "Claude", "claude_desktop_config.json");
    case "darwin":
      return join(homedir(), "Library", "Application Support", "Claude", "claude_desktop_config.json");
    case "linux":
      return join(homedir(), ".config", "Claude", "claude_desktop_config.json");
    default:
      return join(app.getPath("appData"), "Claude", "claude_desktop_config.json");
  }
}

export function getClaudeCliConfigPath(): string {
  return join(homedir(), ".claude.json");
}

export function getCodexConfigPath(): string {
  return join(homedir(), ".codex", "config.toml");
}

export function getCursorConfigPath(): string {
  return join(homedir(), ".cursor", "mcp.json");
}

export function getTraeConfigPath(): string {
  return join(homedir(), ".trae", "mcp.json");
}

// ============================================================
// 程序安装检测:5 个客户端各自实现,准确判断"程序本身装了没"
// ============================================================

/** PATH 中是否存在某个命令(跨平台) */
function commandExists(cmd: string): boolean {
  const probe = process.platform === "win32" ? "where" : "which";
  try {
    const r = spawnSync(probe, [cmd], { stdio: "ignore", shell: false });
    return r.status === 0;
  } catch {
    return false;
  }
}

/** Windows: 扫描注册表 Uninstall keys,找 DisplayName 匹配的项是否存在 */
function registryAppExists(displayNamePattern: RegExp): boolean {
  if (process.platform !== "win32") return false;
  const keys = [
    "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
    "HKLM\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
    "HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall",
  ];
  for (const key of keys) {
    try {
      // 枚举子项
      const r = spawnSync("reg", ["query", key], { encoding: "utf-8", shell: false });
      if (r.status !== 0 || !r.stdout) continue;
      const subKeys = r.stdout
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l.startsWith("HKEY_"));
      for (const subKey of subKeys) {
        const d = spawnSync("reg", ["query", subKey, "/v", "DisplayName"], { encoding: "utf-8", shell: false });
        if (d.status !== 0 || !d.stdout) continue;
        const m = d.stdout.match(/DisplayName\s+REG_SZ\s+(.+)/);
        if (m && displayNamePattern.test(m[1].trim())) {
          return true;
        }
      }
    } catch {
      // ignore
    }
  }
  return false;
}

/** Claude Desktop: Win 检测 exe + 注册表;macOS 检测 .app */
function isClaudeDesktopInstalled(): boolean {
  if (process.platform === "darwin") {
    return existsSync("/Applications/Claude.app");
  }
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
    if (existsSync(join(localAppData, "AnthropicClaude", "Claude.exe"))) return true;
    if (existsSync(join(localAppData, "AnthropicClaude"))) return true;
    return registryAppExists(/^Claude$/i);
  }
  return false;
}

/** Claude CLI: PATH 中是否有 claude 命令 */
function isClaudeCliInstalled(): boolean {
  return commandExists("claude");
}

/** Codex CLI: PATH 中是否有 codex 命令 */
function isCodexInstalled(): boolean {
  return commandExists("codex");
}

/** Cursor: Win 检测 exe;macOS 检测 .app */
function isCursorInstalled(): boolean {
  if (process.platform === "darwin") {
    return existsSync("/Applications/Cursor.app");
  }
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local");
    if (existsSync(join(localAppData, "Programs", "cursor", "Cursor.exe"))) return true;
    return registryAppExists(/^Cursor$/i);
  }
  return false;
}

/** Trae: Win 扫描注册表(中国版叫 "TRAE SOLO CN"/"TRAE Work CN",装在任意路径);macOS 检测 .app */
function isTraeInstalled(): boolean {
  if (process.platform === "darwin") {
    return existsSync("/Applications/Trae.app");
  }
  if (process.platform === "win32") {
    // 注册表 DisplayName 匹配 ^Trae 或 ^TRAE(覆盖 Trae / TRAE SOLO CN / TRAE Work CN 等)
    return registryAppExists(/^(Trae|TRAE)/i);
  }
  return false;
}

const AGENT_REGISTRY: ReadonlyArray<{
  id: string;
  kind: AgentKind;
  name: string;
  getPath: () => string;
  detectInstalled: () => boolean;
}> = [
  {
    id: "claude-desktop",
    kind: "claude-desktop",
    name: "Claude Desktop",
    getPath: getClaudeDesktopConfigPath,
    detectInstalled: isClaudeDesktopInstalled,
  },
  {
    id: "claude-cli",
    kind: "claude-cli",
    name: "Claude CLI",
    getPath: getClaudeCliConfigPath,
    detectInstalled: isClaudeCliInstalled,
  },
  {
    id: "codex",
    kind: "codex",
    name: "Codex (Desktop + CLI)",
    getPath: getCodexConfigPath,
    detectInstalled: isCodexInstalled,
  },
  {
    id: "cursor",
    kind: "cursor",
    name: "Cursor",
    getPath: getCursorConfigPath,
    detectInstalled: isCursorInstalled,
  },
  {
    id: "trae",
    kind: "trae",
    name: "Trae",
    getPath: getTraeConfigPath,
    detectInstalled: isTraeInstalled,
  },
];

export function detectAgents(): DetectedAgent[] {
  return AGENT_REGISTRY.map((entry) => {
    const configPath = entry.getPath();
    return {
      id: entry.id,
      kind: entry.kind,
      name: entry.name,
      configPath,
      installed: entry.detectInstalled(),
      configured: existsSync(configPath),
    };
  });
}

export function getAgentConfigPath(id: string): string | null {
  const entry = AGENT_REGISTRY.find((agent) => agent.id === id);
  return entry ? entry.getPath() : null;
}

// 向后兼容:旧代码用 getClaudeConfigPath
export function getClaudeConfigPath(): string {
  return getClaudeDesktopConfigPath();
}
