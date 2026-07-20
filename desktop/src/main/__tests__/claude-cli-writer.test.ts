// desktop/src/main/__tests__/claude-cli-writer.test.ts
import { describe, it, expect } from "vitest";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

// 每个用例独立目录,避免 Windows 上 fs.rm 跨用例残留导致的 flaky 失败
async function fresh(): Promise<{ configPath: string }> {
  const dir = join(
    tmpdir(),
    `moereview-claude-cli-${randomBytes(6).toString("hex")}`,
  );
  await fs.mkdir(dir, { recursive: true });
  return { configPath: join(dir, ".claude.json") };
}

describe("writeClaudeCliMcpConfig", () => {
  it("creates config when not exists", async () => {
    const { configPath } = await fresh();
    const { writeClaudeCliMcpConfig } = await import("../mcp/claude-cli");
    const result = await writeClaudeCliMcpConfig(configPath, "/fake/adapter.js");
    expect(result.ok).toBe(true);
    expect(result.backupPath).toBeUndefined();
    const content = JSON.parse(await fs.readFile(configPath, "utf-8"));
    expect(content.mcpServers.moereview).toBeDefined();
    expect(content.mcpServers.moereview.command).toBe("node");
    expect(content.mcpServers.moereview.args).toEqual(["/fake/adapter.js"]);
  });

  it("preserves existing mcpServers and other top-level keys", async () => {
    const { configPath } = await fresh();
    const existing = {
      mcpServers: {
        other: { command: "npx", args: ["other-server"] },
      },
      hasCompletedOnboarding: true,
      theme: "dark",
    };
    await fs.writeFile(configPath, JSON.stringify(existing), "utf-8");

    const { writeClaudeCliMcpConfig } = await import("../mcp/claude-cli");
    const result = await writeClaudeCliMcpConfig(configPath, "/fake/adapter.js");
    expect(result.ok).toBe(true);

    const content = JSON.parse(await fs.readFile(configPath, "utf-8"));
    expect(content.mcpServers.other).toBeDefined();
    expect(content.mcpServers.moereview).toBeDefined();
    expect(content.hasCompletedOnboarding).toBe(true);
    expect(content.theme).toBe("dark");
  });

  it("overwrites existing moereview entry", async () => {
    const { configPath } = await fresh();
    const existing = {
      mcpServers: {
        moereview: { command: "old-node", args: ["old-path"] },
      },
    };
    await fs.writeFile(configPath, JSON.stringify(existing), "utf-8");

    const { writeClaudeCliMcpConfig } = await import("../mcp/claude-cli");
    await writeClaudeCliMcpConfig(configPath, "/new/adapter.js");
    const content = JSON.parse(await fs.readFile(configPath, "utf-8"));
    expect(content.mcpServers.moereview.args).toEqual(["/new/adapter.js"]);
  });

  it("creates backup before writing when config exists", async () => {
    const { configPath } = await fresh();
    await fs.writeFile(configPath, '{"old": true}', "utf-8");
    const { writeClaudeCliMcpConfig } = await import("../mcp/claude-cli");
    const result = await writeClaudeCliMcpConfig(configPath, "/fake/adapter.js");
    expect(result.backupPath).toBeDefined();
    const backup = await fs.readFile(result.backupPath!, "utf-8");
    expect(backup).toBe('{"old": true}');
  });

  it("includes MOEREVIEW_HUB_URL env when hubUrl provided", async () => {
    const { configPath } = await fresh();
    const { writeClaudeCliMcpConfig } = await import("../mcp/claude-cli");
    const result = await writeClaudeCliMcpConfig(
      configPath,
      "/fake/adapter.js",
      "http://127.0.0.1:54321",
    );
    expect(result.ok).toBe(true);
    const content = JSON.parse(await fs.readFile(configPath, "utf-8"));
    expect(content.mcpServers.moereview.env.MOEREVIEW_HUB_URL).toBe(
      "http://127.0.0.1:54321",
    );
  });

  it("uses custom nodePath as command when provided", async () => {
    const { configPath } = await fresh();
    const { writeClaudeCliMcpConfig } = await import("../mcp/claude-cli");
    const result = await writeClaudeCliMcpConfig(
      configPath,
      "/fake/adapter.js",
      undefined,
      "C:/bundled/node.exe",
    );
    expect(result.ok).toBe(true);
    const content = JSON.parse(await fs.readFile(configPath, "utf-8"));
    expect(content.mcpServers.moereview.command).toBe("C:/bundled/node.exe");
  });

  it("readClaudeCliConfig returns null when missing", async () => {
    const { configPath } = await fresh();
    const { readClaudeCliConfig } = await import("../mcp/claude-cli");
    const result = await readClaudeCliConfig(configPath);
    expect(result).toBeNull();
  });

  it("readClaudeCliConfig returns parsed config when exists", async () => {
    const { configPath } = await fresh();
    const data = { mcpServers: { foo: { command: "bar" } } };
    await fs.writeFile(configPath, JSON.stringify(data), "utf-8");
    const { readClaudeCliConfig } = await import("../mcp/claude-cli");
    const result = await readClaudeCliConfig(configPath);
    expect(result).not.toBeNull();
    expect(result!.mcpServers?.foo).toBeDefined();
  });
});
