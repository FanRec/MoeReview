import { initStorage } from "./state/persistence.js";
import { initSessions } from "./state/sessions.js";
import { startHttpWsServer, type HubHandle, type HubOptions } from "./ws/server.js";
import { pathToFileURL } from "node:url";

export type { HubHandle, HubOptions } from "./ws/server.js";

export async function startHub(opts: HubOptions = {}): Promise<HubHandle> {
  await initSessions();
  await initStorage();
  return startHttpWsServer(opts);
}

async function main(): Promise<void> {
  const handle = await startHub();
  const address = handle.server.address();
  if (typeof address === "object" && address) {
    console.error(`[moereview] Hub listening on http://127.0.0.1:${address.port}`);
  }

  const shutdown = async (): Promise<void> => {
    await handle.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

const entryUrl = pathToFileURL(process.argv[1] ?? "").href;
if (entryUrl === import.meta.url) {
  main().catch((error) => {
    console.error("[moereview] Hub fatal:", error);
    process.exit(1);
  });
}

