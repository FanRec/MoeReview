// desktop/src/main/__tests__/mcp-detector.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const state = vi.hoisted(() => ({ appData: "" }));

vi.mock("electron", () => ({
  app: {
    getPath: () => state.appData,
  },
}));

// 使用每次运行唯一的目录,避免 Windows 上 fs.rm 残留导致的 flaky 失败
const testBaseDir = join(
  tmpdir(),
  `moereview-detector-test-${randomBytes(6).toString("hex")}`,
);

describe("detectAgents", () => {
  beforeEach(async () => {
    vi.resetModules();
    state.appData = testBaseDir;
    await fs.rm(testBaseDir, { recursive: true, force: true });
    await fs.mkdir(testBaseDir, { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(testBaseDir, { recursive: true, force: true });
  });

  it("returns Claude entry with installed=false when config missing", async () => {
    const { detectAgents } = await import("../mcp/detector");
    const agents = detectAgents();
    const claude = agents.find((a) => a.id === "claude");
    expect(claude).toBeDefined();
    expect(claude!.installed).toBe(false);
  });

  it("returns Claude entry with installed=true when config exists", async () => {
    const claudeDir = join(testBaseDir, "Claude");
    await fs.mkdir(claudeDir, { recursive: true });
    await fs.writeFile(
      join(claudeDir, "claude_desktop_config.json"),
      "{}",
      "utf-8",
    );
    vi.resetModules();
    const { detectAgents } = await import("../mcp/detector");
    const agents = detectAgents();
    const claude = agents.find((a) => a.id === "claude");
    expect(claude!.installed).toBe(true);
  });
});
