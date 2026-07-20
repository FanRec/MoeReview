// desktop/src/main/__tests__/mcp-detector.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const state = vi.hoisted(() => ({ appData: "", home: "" }));

vi.mock("electron", () => ({
  app: {
    getPath: () => state.appData,
  },
}));

vi.mock("node:os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:os")>();
  return {
    ...actual,
    homedir: () => state.home,
  };
});

// 使用每次运行唯一的目录,避免 Windows 上 fs.rm 残留导致的 flaky 失败
const testBaseDir = join(
  tmpdir(),
  `moereview-detector-test-${randomBytes(6).toString("hex")}`,
);

describe("detectAgents", () => {
  beforeEach(async () => {
    vi.resetModules();
    // appData 走 testBaseDir;homedir 走 testBaseDir/home,所有客户端路径都落在测试目录里
    state.appData = join(testBaseDir, "appData");
    state.home = join(testBaseDir, "home");
    await fs.rm(testBaseDir, { recursive: true, force: true });
    await fs.mkdir(state.appData, { recursive: true });
    await fs.mkdir(state.home, { recursive: true });
  });

  afterEach(async () => {
    await fs.rm(testBaseDir, { recursive: true, force: true });
  });

  it("returns all five agents with installed=false when no config exists", async () => {
    const { detectAgents } = await import("../mcp/detector");
    const agents = detectAgents();
    expect(agents).toHaveLength(5);

    const ids = agents.map((a) => a.id).sort();
    expect(ids).toEqual(["claude-cli", "claude-desktop", "codex", "cursor", "trae"].sort());

    for (const a of agents) {
      expect(a.installed).toBe(false);
      expect(a.kind).toBe(a.id);
      expect(a.configPath.length).toBeGreaterThan(0);
    }
  });

  it("detects Claude Desktop as installed when config exists", async () => {
    const claudeDir = join(state.appData, "Claude");
    await fs.mkdir(claudeDir, { recursive: true });
    await fs.writeFile(
      join(claudeDir, "claude_desktop_config.json"),
      "{}",
      "utf-8",
    );
    vi.resetModules();
    const { detectAgents } = await import("../mcp/detector");
    const agents = detectAgents();
    const claude = agents.find((a) => a.id === "claude-desktop");
    expect(claude!.installed).toBe(true);
    expect(claude!.kind).toBe("claude-desktop");
    expect(claude!.name).toBe("Claude Desktop");

    const cli = agents.find((a) => a.id === "claude-cli");
    expect(cli!.installed).toBe(false);
    const codex = agents.find((a) => a.id === "codex");
    expect(codex!.installed).toBe(false);
  });

  it("detects Claude CLI as installed when ~/.claude.json exists", async () => {
    await fs.writeFile(join(state.home, ".claude.json"), "{}", "utf-8");
    vi.resetModules();
    const { detectAgents } = await import("../mcp/detector");
    const agents = detectAgents();
    const cli = agents.find((a) => a.id === "claude-cli");
    expect(cli!.installed).toBe(true);
    expect(cli!.kind).toBe("claude-cli");
    expect(cli!.name).toBe("Claude CLI");
    expect(cli!.configPath.endsWith(".claude.json")).toBe(true);
  });

  it("detects Codex as installed when ~/.codex/config.toml exists", async () => {
    await fs.mkdir(join(state.home, ".codex"), { recursive: true });
    await fs.writeFile(join(state.home, ".codex", "config.toml"), "", "utf-8");
    vi.resetModules();
    const { detectAgents } = await import("../mcp/detector");
    const agents = detectAgents();
    const codex = agents.find((a) => a.id === "codex");
    expect(codex!.installed).toBe(true);
    expect(codex!.kind).toBe("codex");
    expect(codex!.name).toBe("Codex (Desktop + CLI)");
    expect(codex!.configPath.endsWith("config.toml")).toBe(true);
  });

  it("detects Cursor as installed when ~/.cursor/mcp.json exists", async () => {
    await fs.mkdir(join(state.home, ".cursor"), { recursive: true });
    await fs.writeFile(join(state.home, ".cursor", "mcp.json"), "{}", "utf-8");
    vi.resetModules();
    const { detectAgents } = await import("../mcp/detector");
    const agents = detectAgents();
    const cursor = agents.find((a) => a.id === "cursor");
    expect(cursor!.installed).toBe(true);
    expect(cursor!.kind).toBe("cursor");
    expect(cursor!.name).toBe("Cursor");
    expect(cursor!.configPath.endsWith("mcp.json")).toBe(true);
  });

  it("detects Trae as installed when ~/.trae/mcp.json exists", async () => {
    await fs.mkdir(join(state.home, ".trae"), { recursive: true });
    await fs.writeFile(join(state.home, ".trae", "mcp.json"), "{}", "utf-8");
    vi.resetModules();
    const { detectAgents } = await import("../mcp/detector");
    const agents = detectAgents();
    const trae = agents.find((a) => a.id === "trae");
    expect(trae!.installed).toBe(true);
    expect(trae!.kind).toBe("trae");
    expect(trae!.name).toBe("Trae");
    expect(trae!.configPath.endsWith("mcp.json")).toBe(true);
  });

  it("getAgentConfigPath returns path for known id and null for unknown", async () => {
    const { getAgentConfigPath } = await import("../mcp/detector");
    const desktop = getAgentConfigPath("claude-desktop");
    expect(desktop).not.toBeNull();
    expect(desktop!.endsWith("claude_desktop_config.json")).toBe(true);

    const cli = getAgentConfigPath("claude-cli");
    expect(cli).not.toBeNull();
    expect(cli!.endsWith(".claude.json")).toBe(true);

    const codex = getAgentConfigPath("codex");
    expect(codex).not.toBeNull();
    expect(codex!.endsWith("config.toml")).toBe(true);

    const cursor = getAgentConfigPath("cursor");
    expect(cursor).not.toBeNull();
    expect(cursor!.endsWith("mcp.json")).toBe(true);

    const trae = getAgentConfigPath("trae");
    expect(trae).not.toBeNull();
    expect(trae!.endsWith("mcp.json")).toBe(true);

    expect(getAgentConfigPath("unknown")).toBeNull();
  });
});
