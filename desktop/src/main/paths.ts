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

/**
 * 解析 MCP adapter 路径。
 *
 * 打包模式下优先用 dist-bundle(esbuild bundle 后的单文件,含所有依赖,
 * 无需 node_modules),fallback 到 dist/index.js(开发态用,需要 node_modules)。
 * dev 模式直接用 dist/index.js。
 */
export function resolveMcpAdapterPath(): string {
  if (app.isPackaged) {
    const bundled = join(process.resourcesPath, "mcp-server", "dist-bundle", "index.js");
    if (existsSync(bundled)) {
      return bundled;
    }
  }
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

/**
 * 解析 bundled node 可执行文件路径。
 *
 * 打包模式下优先用 resources/node/ 下的 node 可执行文件,这样用户机器
 * 无需装 Node.js。若打包目录里没找到(比如打包时没放 node 二进制),
 * fallback 到系统 PATH 的 "node",让开发态和增量打包仍可工作。
 *
 * 跨平台:Windows 用 node.exe,macOS/Linux 用 node。
 */
export function resolveBundledNodePath(): string {
  if (app.isPackaged) {
    const exeName = process.platform === "win32" ? "node.exe" : "node";
    const bundled = join(process.resourcesPath, "node", exeName);
    if (existsSync(bundled)) {
      return bundled;
    }
  }
  return "node";
}
