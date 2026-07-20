// desktop/src/main/__tests__/paths.test.ts
import { describe, it, expect, vi, beforeEach } from "vitest";
import { join } from "node:path";

const electronState = vi.hoisted(() => ({
  app: {
    isPackaged: false as boolean,
    getAppPath: () => "/fake/app/path",
  },
}));

vi.mock("electron", () => electronState);

describe("paths", () => {
  beforeEach(() => {
    vi.resetModules();
    electronState.app.isPackaged = false;
  });

  it("dev mode resolves relative to project root", async () => {
    const { resolveResource } = await import("../paths");
    const result = resolveResource("mcp-server/dist/index.js");
    expect(result).toContain("mcp-server");
    expect(result).toContain("dist");
    expect(result).toContain("index.js");
  });

  it("packaged mode resolves to process.resourcesPath", async () => {
    electronState.app.isPackaged = true;
    process.resourcesPath = "/fake/resources";
    vi.resetModules();
    const { resolveResource } = await import("../paths");
    const result = resolveResource("mcp-server/dist/index.js");
    const expected = join("/fake/resources", "mcp-server/dist/index.js");
    expect(result).toBe(expected);
    delete process.resourcesPath;
  });

  it("resolveMcpAdapterPath returns index.js path", async () => {
    const { resolveMcpAdapterPath } = await import("../paths");
    const result = resolveMcpAdapterPath();
    expect(result.replace(/\\/g, "/").endsWith("mcp-server/dist/index.js")).toBe(true);
  });

  it("resolveBundledNodePath returns 'node' in dev mode", async () => {
    const { resolveBundledNodePath } = await import("../paths");
    expect(resolveBundledNodePath()).toBe("node");
  });

  it("resolveBundledNodePath returns 'node' in packaged mode when bundled missing", async () => {
    electronState.app.isPackaged = true;
    process.resourcesPath = "/fake/resources";
    vi.resetModules();
    const { resolveBundledNodePath } = await import("../paths");
    // /fake/resources/node/node.exe 不存在 → fallback "node"
    expect(resolveBundledNodePath()).toBe("node");
    delete process.resourcesPath;
  });
});
