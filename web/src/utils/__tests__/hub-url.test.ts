import { describe, it, expect, beforeEach } from "vitest";
import { getHubOrigin, getWsUrl } from "../hub-url";

describe("hub-url", () => {
  beforeEach(() => {
    (window as unknown as { __MOEREVIEW_HUB_URL__?: string }).__MOEREVIEW_HUB_URL__ = undefined;
  });

  it("returns localhost:3456 when no desktop env injected", () => {
    expect(getHubOrigin()).toBe("http://localhost:3456");
    expect(getWsUrl()).toBe("ws://localhost:3456/ws");
  });

  it("returns injected URL when desktop env present", () => {
    (window as unknown as { __MOEREVIEW_HUB_URL__?: string }).__MOEREVIEW_HUB_URL__ = "http://127.0.0.1:54321";
    expect(getHubOrigin()).toBe("http://127.0.0.1:54321");
    expect(getWsUrl()).toBe("ws://127.0.0.1:54321/ws");
  });

  it("converts http to ws protocol", () => {
    (window as unknown as { __MOEREVIEW_HUB_URL__?: string }).__MOEREVIEW_HUB_URL__ = "http://127.0.0.1:54321";
    expect(getWsUrl().startsWith("ws://")).toBe(true);
  });

  it("handles https to wss conversion", () => {
    (window as unknown as { __MOEREVIEW_HUB_URL__?: string }).__MOEREVIEW_HUB_URL__ = "https://example.com:8443";
    expect(getWsUrl()).toBe("wss://example.com:8443/ws");
  });
});
