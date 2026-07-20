// desktop/src/main/__tests__/claude-writer.test.ts
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

// 使用每次运行唯一的目录,避免 Windows 上 fs.rm 残留导致的 flaky 失败
const testDir = join(
  tmpdir(),
  `moereview-claude-test-${randomBytes(6).toString("hex")}`,
);
const testConfigPath = join(testDir, "claude_desktop_config.json");

describe("writeClaudeMcpConfig", () => {
  beforeEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
    await fs.mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it("creates config when not exists", async () => {
    const { writeClaudeMcpConfig } = await import("../mcp/claude");
    const result = await writeClaudeMcpConfig(testConfigPath, "/fake/adapter.js");
    expect(result.ok).toBe(true);
    const content = JSON.parse(await fs.readFile(testConfigPath, "utf-8"));
    expect(content.mcpServers.moereview).toBeDefined();
    expect(content.mcpServers.moereview.command).toBe("node");
    expect(content.mcpServers.moereview.args).toEqual(["/fake/adapter.js"]);
  });

  it("preserves existing mcpServers", async () => {
    const existing = {
      mcpServers: {
        other: { command: "npx", args: ["other-server"] },
      },
      globalShortcut: "Ctrl+Space",
    };
    await fs.writeFile(testConfigPath, JSON.stringify(existing), "utf-8");

    const { writeClaudeMcpConfig } = await import("../mcp/claude");
    const result = await writeClaudeMcpConfig(testConfigPath, "/fake/adapter.js");
    expect(result.ok).toBe(true);

    const content = JSON.parse(await fs.readFile(testConfigPath, "utf-8"));
    expect(content.mcpServers.other).toBeDefined();
    expect(content.mcpServers.moereview).toBeDefined();
    expect(content.globalShortcut).toBe("Ctrl+Space");
  });

  it("overwrites existing moereview entry", async () => {
    const existing = {
      mcpServers: {
        moereview: { command: "old-node", args: ["old-path"] },
      },
    };
    await fs.writeFile(testConfigPath, JSON.stringify(existing), "utf-8");

    const { writeClaudeMcpConfig } = await import("../mcp/claude");
    await writeClaudeMcpConfig(testConfigPath, "/new/adapter.js");
    const content = JSON.parse(await fs.readFile(testConfigPath, "utf-8"));
    expect(content.mcpServers.moereview.args).toEqual(["/new/adapter.js"]);
  });

  it("creates backup before writing", async () => {
    await fs.writeFile(testConfigPath, '{"old": true}', "utf-8");
    const { writeClaudeMcpConfig } = await import("../mcp/claude");
    const result = await writeClaudeMcpConfig(testConfigPath, "/fake/adapter.js");
    expect(result.backupPath).toBeDefined();
    const backup = await fs.readFile(result.backupPath!, "utf-8");
    expect(backup).toBe('{"old": true}');
  });

  it("includes MOEREVIEW_HUB_URL env when hubUrl provided", async () => {
    const { writeClaudeMcpConfig } = await import("../mcp/claude");
    const result = await writeClaudeMcpConfig(
      testConfigPath,
      "/fake/adapter.js",
      "http://127.0.0.1:54321",
    );
    expect(result.ok).toBe(true);
    const content = JSON.parse(await fs.readFile(testConfigPath, "utf-8"));
    expect(content.mcpServers.moereview.env.MOEREVIEW_HUB_URL).toBe(
      "http://127.0.0.1:54321",
    );
  });

  it("uses custom nodePath as command when provided", async () => {
    const { writeClaudeMcpConfig } = await import("../mcp/claude");
    const result = await writeClaudeMcpConfig(
      testConfigPath,
      "/fake/adapter.js",
      undefined,
      "C:/bundled/node.exe",
    );
    expect(result.ok).toBe(true);
    const content = JSON.parse(await fs.readFile(testConfigPath, "utf-8"));
    expect(content.mcpServers.moereview.command).toBe("C:/bundled/node.exe");
    expect(content.mcpServers.moereview.args).toEqual(["/fake/adapter.js"]);
  });
});
