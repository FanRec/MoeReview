// desktop/src/main/__tests__/hub-bridge.test.ts
import { describe, it, expect, afterEach } from "vitest";
import { startHubBridge, stopHubBridge, getHubUrl } from "../hub-bridge";

describe("hub-bridge", () => {
  afterEach(async () => {
    await stopHubBridge();
  });

  it("startHubBridge returns http URL with port", async () => {
    const url = await startHubBridge({ port: 0 });
    expect(url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  });

  it("getHubUrl returns started URL", async () => {
    const url = await startHubBridge({ port: 0 });
    expect(getHubUrl()).toBe(url);
  });

  it("getHubUrl throws before start", async () => {
    await stopHubBridge();
    expect(() => getHubUrl()).toThrow(/not started/i);
  });

  it("stopHubBridge stops the server", async () => {
    await startHubBridge({ port: 0 });
    await stopHubBridge();
    expect(() => getHubUrl()).toThrow(/not started/i);
  });
});
