// desktop/src/main/__tests__/mcp-detector.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { promises as fs } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

const state = vi.hoisted(() => ({
  appData: "",
  home: "",
  // mock 程序安装检测结果:agentId → installed
  installedMap: {} as Record<string, boolean>,
}));

vi.mock("electron", () => ({
  app: {
    getPath: () => state.appData,
  },
}));

// 用 importOriginal 保留真实的 tmpdir,只覆盖 homedir
// 这样 testBaseDir 会用真实系统 temp 目录(绝对路径),避免相对路径在 Windows 上的清理问题
vi.mock("node:os", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:os")>();
  return {
    ...actual,
    homedir: () => state.home,
  };
});

// mock child_process.spawnSync: 拦截 where/which(命令检测) 和 reg(注册表检测)
vi.mock("node:child_process", () => ({
  spawnSync: vi.fn((cmd: string, args: string[]) => {
    // 命令检测:where/which <cmd>
    if (cmd === "where" || cmd === "which") {
      const target = args[0];
      const map: Record<string, string> = {
        claude: "claude-cli",
        codex: "codex",
      };
      const agentId = map[target];
      if (agentId && state.installedMap[agentId]) {
        return { status: 0, stdout: `/fake/${target}`, stderr: "" };
      }
      return { status: 1, stdout: "", stderr: "not found" };
    }
    // 注册表检测:reg query(测试环境不命中)
    return { status: 1, stdout: "", stderr: "" };
  }),
}));

// 顶层 import:vi.mock 是 hoisted 的,会在 import 前执行,detector.ts 解析到 mock 版本
import { detectAgents, getAgentConfigPath } from "../mcp/detector";

// 每个用例独立的 base 目录,避免 Windows 上 fs.rm 跨用例残留导致的 flaky 失败
let testBaseDir = "";

describe("detectAgents", () => {
  beforeEach(async () => {
    // 每次用唯一目录,彻底隔离
    testBaseDir = join(
      tmpdir(),
      `moereview-detector-test-${randomBytes(6).toString("hex")}`,
    );
    state.appData = join(testBaseDir, "appData");
    state.home = join(testBaseDir, "home");
    state.installedMap = {};
    await fs.mkdir(state.appData, { recursive: true });
    await fs.mkdir(state.home, { recursive: true });
  });

  afterEach(async () => {
    if (testBaseDir) {
      await fs.rm(testBaseDir, { recursive: true, force: true });
    }
  });

  it("returns all five agents with installed=false and configured=false when nothing exists", () => {
    const agents = detectAgents();
    expect(agents).toHaveLength(5);

    const ids = agents.map((a) => a.id).sort();
    expect(ids).toEqual(["claude-cli", "claude-desktop", "codex", "cursor", "trae"].sort());

    for (const a of agents) {
      expect(a.installed).toBe(false);
      expect(a.configured).toBe(false);
      expect(a.kind).toBe(a.id);
      expect(a.configPath.length).toBeGreaterThan(0);
      // 确认 mock 生效:configPath 指向测试目录,不是真实 home
      expect(a.configPath).toContain(testBaseDir);
    }
  });

  it("configured=true when Claude Desktop config exists, installed stays false (no exe)", async () => {
    const claudeDir = join(state.appData, "Claude");
    await fs.mkdir(claudeDir, { recursive: true });
    await fs.writeFile(
      join(claudeDir, "claude_desktop_config.json"),
      "{}",
      "utf-8",
    );
    const agents = detectAgents();
    const claude = agents.find((a) => a.id === "claude-desktop");
    expect(claude!.configured).toBe(true);
    expect(claude!.installed).toBe(false); // 测试环境无 exe
    expect(claude!.kind).toBe("claude-desktop");
    expect(claude!.name).toBe("Claude Desktop");
  });

  it("configured=true when ~/.claude.json exists", async () => {
    await fs.writeFile(join(state.home, ".claude.json"), "{}", "utf-8");
    const agents = detectAgents();
    const cli = agents.find((a) => a.id === "claude-cli");
    expect(cli!.configured).toBe(true);
    expect(cli!.configPath.endsWith(".claude.json")).toBe(true);
  });

  it("installed=true for Claude CLI when 'claude' is in PATH (mocked)", () => {
    state.installedMap = { "claude-cli": true };
    const agents = detectAgents();
    const cli = agents.find((a) => a.id === "claude-cli");
    expect(cli!.installed).toBe(true);
    expect(cli!.configured).toBe(false); // mock homedir 指向 testBaseDir,配置文件不存在
  });

  it("installed=true for Codex when 'codex' is in PATH (mocked)", () => {
    state.installedMap = { codex: true };
    const agents = detectAgents();
    const codex = agents.find((a) => a.id === "codex");
    expect(codex!.installed).toBe(true);
    expect(codex!.configured).toBe(false);
  });

  it("configured=true when ~/.codex/config.toml exists", async () => {
    await fs.mkdir(join(state.home, ".codex"), { recursive: true });
    await fs.writeFile(join(state.home, ".codex", "config.toml"), "", "utf-8");
    const agents = detectAgents();
    const codex = agents.find((a) => a.id === "codex");
    expect(codex!.configured).toBe(true);
    expect(codex!.name).toBe("Codex (Desktop + CLI)");
    expect(codex!.configPath.endsWith("config.toml")).toBe(true);
  });

  it("configured=true when ~/.cursor/mcp.json exists", async () => {
    await fs.mkdir(join(state.home, ".cursor"), { recursive: true });
    await fs.writeFile(join(state.home, ".cursor", "mcp.json"), "{}", "utf-8");
    const agents = detectAgents();
    const cursor = agents.find((a) => a.id === "cursor");
    expect(cursor!.configured).toBe(true);
    expect(cursor!.kind).toBe("cursor");
    expect(cursor!.name).toBe("Cursor");
    expect(cursor!.configPath.endsWith("mcp.json")).toBe(true);
  });

  it("configured=true when ~/.trae/mcp.json exists", async () => {
    await fs.mkdir(join(state.home, ".trae"), { recursive: true });
    await fs.writeFile(join(state.home, ".trae", "mcp.json"), "{}", "utf-8");
    const agents = detectAgents();
    const trae = agents.find((a) => a.id === "trae");
    expect(trae!.configured).toBe(true);
    expect(trae!.kind).toBe("trae");
    expect(trae!.name).toBe("Trae");
    expect(trae!.configPath.endsWith("mcp.json")).toBe(true);
  });

  it("both installed and configured can be true simultaneously", async () => {
    // Claude CLI 在 PATH + 配置文件存在
    state.installedMap = { "claude-cli": true };
    await fs.writeFile(join(state.home, ".claude.json"), "{}", "utf-8");
    const agents = detectAgents();
    const cli = agents.find((a) => a.id === "claude-cli");
    expect(cli!.installed).toBe(true);
    expect(cli!.configured).toBe(true);
  });

  it("getAgentConfigPath returns path for known id and null for unknown", () => {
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
