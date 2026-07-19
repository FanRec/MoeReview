// desktop/src/preload/__tests__/api.test.ts
import { describe, it, expect, vi } from "vitest";

vi.mock("electron", () => ({
  contextBridge: {
    exposeInMainWorld: vi.fn((name, api) => {
      (globalThis as any)[name] = api;
    }),
  },
  ipcRenderer: {
    invoke: vi.fn(),
    on: vi.fn(),
  },
}));

describe("preload API", () => {
  it("exposes moereviewDesktop with getHubUrl", async () => {
    await import("../index");
    const api = (globalThis as any).moereviewDesktop;
    expect(api).toBeDefined();
    expect(typeof api.getHubUrl).toBe("function");
  });

  it("exposes config API for MCP setup wizard", async () => {
    await import("../index");
    const api = (globalThis as any).moereviewDesktop;
    expect(api.config).toBeDefined();
    expect(typeof api.config.detectAgents).toBe("function");
    expect(typeof api.config.writeClaudeConfig).toBe("function");
    expect(typeof api.config.getAdapterPath).toBe("function");
  });

  it("exposes isFirstLaunch", async () => {
    await import("../index");
    const api = (globalThis as any).moereviewDesktop;
    expect(typeof api.isFirstLaunch).toBe("function");
  });
});
