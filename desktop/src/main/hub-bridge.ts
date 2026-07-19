// desktop/src/main/hub-bridge.ts
import { startHub, type HubHandle } from "../../../mcp-server/dist/hub.js";

let handle: HubHandle | null = null;
let hubUrl: string | null = null;

export interface HubBridgeOptions {
  port?: number;
  staticDir?: string;
}

export async function startHubBridge(opts: HubBridgeOptions = {}): Promise<string> {
  if (handle) {
    throw new Error("Hub already started");
  }
  handle = await startHub({ port: opts.port ?? 0, host: "127.0.0.1" });
  const address = handle.server.address();
  if (typeof address !== "object" || !address) {
    throw new Error("Hub server address unavailable");
  }
  hubUrl = `http://127.0.0.1:${address.port}`;
  console.log(`[moereview-desktop] Hub started at ${hubUrl}`);
  return hubUrl;
}

export function getHubUrl(): string {
  if (!hubUrl) {
    throw new Error("Hub not started");
  }
  return hubUrl;
}

export function isHubRunning(): boolean {
  return handle !== null;
}

export async function stopHubBridge(): Promise<void> {
  if (!handle) return;
  await handle.close();
  handle = null;
  hubUrl = null;
  console.log("[moereview-desktop] Hub stopped");
}
