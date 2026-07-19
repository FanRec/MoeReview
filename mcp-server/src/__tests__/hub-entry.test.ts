import { describe, it, expect, afterEach } from "vitest";
import { startHub } from "../hub.js";
import type { Server } from "node:http";

describe("startHub", () => {
  let handle: { server: Server; close: () => Promise<void> } | null = null;

  afterEach(async () => {
    if (handle) {
      await handle.close();
      handle = null;
    }
  });

  it("accepts port option and returns server with close", async () => {
    handle = await startHub({ port: 0 });
    expect(handle).toBeDefined();
    expect(handle!.server).toBeDefined();
    expect(typeof handle!.close).toBe("function");
    const address = handle!.server.address();
    expect(typeof address).toBe("object");
    expect(address!.port).toBeGreaterThan(0);
  });

  it("accepts staticDir option", async () => {
    const tmpDir = await import("node:os").then((os) => os.tmpdir());
    handle = await startHub({ port: 0, staticDir: tmpDir });
    expect(handle!.server).toBeDefined();
  });

  it("close stops the server", async () => {
    handle = await startHub({ port: 0 });
    await handle!.close();
    expect(handle!.server.address()).toBeNull();
    handle = null;
  });
});
