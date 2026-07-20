// desktop/src/main/__tests__/codex-writer.test.ts
import { describe, it, expect } from "vitest";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { parse as parseToml } from "@iarna/toml";

// 每个用例独立目录,避免 Windows 上 fs.rm 跨用例残留导致的 flaky 失败
async function fresh(): Promise<{ configPath: string }> {
  const dir = join(
    tmpdir(),
    `moereview-codex-${randomBytes(6).toString("hex")}`,
  );
  await fs.mkdir(dir, { recursive: true });
  return { configPath: join(dir, "config.toml") };
}

describe("writeCodexMcpConfig", () => {
  it("creates config when not exists", async () => {
    const { configPath } = await fresh();
    const { writeCodexMcpConfig } = await import("../mcp/codex");
    const result = await writeCodexMcpConfig(configPath, "/fake/adapter.js");
    expect(result.ok).toBe(true);
    expect(result.backupPath).toBeUndefined();
    const raw = await fs.readFile(configPath, "utf-8");
    const content = parseToml(raw) as unknown as {
      mcp_servers: { moereview: { command: string; args: string[] } };
    };
    expect(content.mcp_servers.moereview).toBeDefined();
    expect(content.mcp_servers.moereview.command).toBe("node");
    expect(content.mcp_servers.moereview.args).toEqual(["/fake/adapter.js"]);
  });

  it("preserves existing mcp_servers and other top-level keys", async () => {
    const { configPath } = await fresh();
    // 注意:顶层字段必须放在所有 [table] 之前,否则会被归到 table 下
    const existingToml = [
      'model = "gpt-5"',
      'project_doc_max_bytes = 100000',
      '',
      '[mcp_servers.other]',
      'command = "npx"',
      'args = ["other-server"]',
      '',
    ].join("\n");
    await fs.writeFile(configPath, existingToml, "utf-8");

    const { writeCodexMcpConfig } = await import("../mcp/codex");
    const result = await writeCodexMcpConfig(configPath, "/fake/adapter.js");
    expect(result.ok).toBe(true);

    const content = parseToml(await fs.readFile(configPath, "utf-8")) as unknown as {
      mcp_servers: Record<string, unknown>;
      model: string;
      project_doc_max_bytes: number;
    };
    expect(content.mcp_servers.other).toBeDefined();
    expect(content.mcp_servers.moereview).toBeDefined();
    expect(content.model).toBe("gpt-5");
    expect(content.project_doc_max_bytes).toBe(100000);
  });

  it("overwrites existing moereview entry", async () => {
    const { configPath } = await fresh();
    const existingToml = [
      '[mcp_servers.moereview]',
      'command = "old-node"',
      'args = ["old-path"]',
      '',
    ].join("\n");
    await fs.writeFile(configPath, existingToml, "utf-8");

    const { writeCodexMcpConfig } = await import("../mcp/codex");
    await writeCodexMcpConfig(configPath, "/new/adapter.js");
    const content = parseToml(await fs.readFile(configPath, "utf-8")) as unknown as {
      mcp_servers: { moereview: { args: string[] } };
    };
    expect(content.mcp_servers.moereview.args).toEqual(["/new/adapter.js"]);
  });

  it("creates backup before writing when config exists", async () => {
    const { configPath } = await fresh();
    const oldContent = 'model = "gpt-5"\n';
    await fs.writeFile(configPath, oldContent, "utf-8");
    const { writeCodexMcpConfig } = await import("../mcp/codex");
    const result = await writeCodexMcpConfig(configPath, "/fake/adapter.js");
    expect(result.backupPath).toBeDefined();
    const backup = await fs.readFile(result.backupPath!, "utf-8");
    expect(backup).toBe(oldContent);
  });

  it("includes MOEREVIEW_HUB_URL env when hubUrl provided", async () => {
    const { configPath } = await fresh();
    const { writeCodexMcpConfig } = await import("../mcp/codex");
    const result = await writeCodexMcpConfig(
      configPath,
      "/fake/adapter.js",
      "http://127.0.0.1:54321",
    );
    expect(result.ok).toBe(true);
    const content = parseToml(await fs.readFile(configPath, "utf-8")) as unknown as {
      mcp_servers: {
        moereview: { env: Record<string, string> };
      };
    };
    expect(content.mcp_servers.moereview.env.MOEREVIEW_HUB_URL).toBe(
      "http://127.0.0.1:54321",
    );
  });

  it("uses custom nodePath as command when provided", async () => {
    const { configPath } = await fresh();
    const { writeCodexMcpConfig } = await import("../mcp/codex");
    const result = await writeCodexMcpConfig(
      configPath,
      "/fake/adapter.js",
      undefined,
      "C:/bundled/node.exe",
    );
    expect(result.ok).toBe(true);
    const content = parseToml(await fs.readFile(configPath, "utf-8")) as unknown as {
      mcp_servers: { moereview: { command: string } };
    };
    expect(content.mcp_servers.moereview.command).toBe("C:/bundled/node.exe");
  });

  it("readCodexConfig returns null when missing", async () => {
    const { configPath } = await fresh();
    const { readCodexConfig } = await import("../mcp/codex");
    const result = await readCodexConfig(configPath);
    expect(result).toBeNull();
  });

  it("readCodexConfig returns parsed config when exists", async () => {
    const { configPath } = await fresh();
    const toml = 'model = "gpt-5"\n[mcp_servers.foo]\ncommand = "bar"\n';
    await fs.writeFile(configPath, toml, "utf-8");
    const { readCodexConfig } = await import("../mcp/codex");
    const result = await readCodexConfig(configPath);
    expect(result).not.toBeNull();
    expect(result!.mcp_servers?.foo).toBeDefined();
  });
});
