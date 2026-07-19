// desktop/src/main/mcp/detector.ts
import { app } from "electron";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import type { DetectedAgent } from "./types";

export function getClaudeConfigPath(): string {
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

export function detectAgents(): DetectedAgent[] {
  const claudePath = getClaudeConfigPath();
  return [
    {
      id: "claude",
      name: "Claude Desktop",
      configPath: claudePath,
      installed: existsSync(claudePath),
    },
  ];
}
