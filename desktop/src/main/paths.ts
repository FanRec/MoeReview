// desktop/src/main/paths.ts
import { app } from "electron";
import { join } from "node:path";
import { existsSync } from "node:fs";

export function resolveResource(relPath: string): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, relPath);
  }
  return join(app.getAppPath(), "..", relPath);
}

export function resolveMcpAdapterPath(): string {
  return resolveResource(join("mcp-server", "dist", "index.js"));
}

export function ensureMcpAdapterExists(): void {
  const path = resolveMcpAdapterPath();
  if (!existsSync(path)) {
    throw new Error(
      `MCP adapter not found at ${path}. Run "npm run build" in mcp-server/ first.`,
    );
  }
}
