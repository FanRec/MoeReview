/**
 * MoeReview Hub: long-lived HTTP + WebSocket service.
 *
 * The Hub owns the browser connection, local session data, and Agent routing.
 * MCP Agent adapter processes are temporary clients that register here and
 * proxy tool calls through `/api/agent-connections/:agentId/tools`.
 */

import http from "node:http";
import { existsSync, readFile, stat } from "node:fs";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import {
  appendActivityLog,
  appendQaHistory,
  readData,
  toggleFavorite,
} from "../state/persistence.js";
import { pushEvent } from "../state/store.js";
import {
  clearAgentConnection,
  createSession,
  deleteSession,
  ensureSession,
  getMostRecentSessionId,
  initSessions,
  listSessions,
  readMeta,
  touchSession,
  updateAgentConnection,
  updateSessionTitle,
  withSessionContext,
  getActiveSessionId,
  type AgentConnectionStatus,
} from "../state/sessions.js";
import { withAgentContext } from "../state/agentContext.js";
import { allTools } from "../tools/registry.js";

const PORT = Number(process.env.MOEREVIEW_HUB_PORT ?? 3456);
const AGENT_STALE_MS = 30_000;

const __dirname = dirname(fileURLToPath(import.meta.url));
const WEB_DIST = join(__dirname, "..", "..", "..", "web", "dist");

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

interface WebClient {
  id: string;
  ws: WebSocket;
  openSessionId?: string;
}

interface AgentClient {
  agentId: string;
  boundSessionId: string;
  clientName: string;
  connectedAt: number;
  lastSeenAt: number;
}

const webClients = new Map<string, WebClient>();
const agents = new Map<string, AgentClient>();
const serverStartedAt = Date.now();

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function json(res: http.ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(body));
}

async function readBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf-8")) as Record<string, unknown>;
  } catch {
    throw new Error("invalid JSON body");
  }
}

function send(client: WebClient, message: unknown): void {
  if (client.ws.readyState !== WebSocket.OPEN) return;
  client.ws.send(JSON.stringify(message));
}

export function broadcast(command: Record<string, unknown>): void {
  const sessionId = String(command.sessionId ?? getActiveSessionId());
  const payload = { ...command, sessionId };
  for (const client of webClients.values()) {
    if (!sessionId || !client.openSessionId || client.openSessionId === sessionId) {
      send(client, payload);
    }
  }
}

async function broadcastSessionsUpdate(currentId?: string): Promise<void> {
  const sessions = await listSessions();
  for (const client of webClients.values()) {
    send(client, {
      tool: "sessions_update",
      sessions,
      currentId: currentId ?? client.openSessionId ?? "",
    });
  }
}

async function broadcastPagesUpdate(sessionId: string): Promise<void> {
  const pages = await readData<unknown[]>("pages.json", sessionId);
  broadcast({ tool: "session_pages_update", sessionId, pages });
}

async function broadcastFavorites(sessionId: string): Promise<void> {
  const favorites = await readData<unknown[]>("favorites.json", sessionId);
  broadcast({ tool: "favorites_update", sessionId, favorites });
}

async function broadcastGuidance(sessionId: string): Promise<void> {
  const guidance = await readData<Record<string, unknown>>("guidance.json", sessionId);
  broadcast({ tool: "guidance_update", sessionId, guidance });
}

export async function broadcastAgentStatus(sessionId: string): Promise<void> {
  const meta = await readMeta(sessionId);
  broadcast({
    tool: "agent_status_update",
    sessionId,
    status: meta?.agentConnection?.status ?? "offline",
    agentId: meta?.agentConnection?.agentId,
    lastSeenAt: meta?.agentConnection?.lastSeenAt,
  });
  await broadcastSessionsUpdate(sessionId);
}

export function getConnectionDiagnostics(): {
  clientConnected: boolean;
  readyState: number | null;
  bufferedCommands: number;
  webClients: number;
} {
  const first = webClients.values().next().value as WebClient | undefined;
  return {
    clientConnected: webClients.size > 0,
    readyState: first?.ws.readyState ?? null,
    bufferedCommands: 0,
    webClients: webClients.size,
  };
}

export function getHubDiagnostics(): Record<string, unknown> {
  return {
    webClients: webClients.size,
    agents: Array.from(agents.values()).map((agent) => ({
      agentId: agent.agentId,
      boundSessionId: agent.boundSessionId,
      clientName: agent.clientName,
      connectedAt: agent.connectedAt,
      lastSeenAt: agent.lastSeenAt,
    })),
    uptimeMs: Date.now() - serverStartedAt,
  };
}

export async function bindAgentToSession(agentId: string, sessionId: string): Promise<void> {
  const agent = agents.get(agentId);
  if (!agent) throw new Error(`agent not found: ${agentId}`);
  await ensureSession(sessionId);
  agent.boundSessionId = sessionId;
  agent.lastSeenAt = Date.now();
  await updateAgentConnection(sessionId, {
    status: "idle",
    agentId,
    clientName: agent.clientName,
    connectedAt: agent.connectedAt,
    lastSeenAt: agent.lastSeenAt,
  });
  await broadcastAgentStatus(sessionId);
}

async function setAgentStatus(agent: AgentClient, status: AgentConnectionStatus): Promise<void> {
  agent.lastSeenAt = Date.now();
  await updateAgentConnection(agent.boundSessionId, {
    status,
    agentId: agent.agentId,
    clientName: agent.clientName,
    connectedAt: agent.connectedAt,
    lastSeenAt: agent.lastSeenAt,
  });
  await broadcastAgentStatus(agent.boundSessionId);
}

async function registerAgent(body: Record<string, unknown>): Promise<AgentClient> {
  const agentId = makeId("agent");
  const boundSessionId = await getMostRecentSessionId();
  const now = Date.now();
  const agent: AgentClient = {
    agentId,
    boundSessionId,
    clientName: String(body.clientName ?? "MCP Agent"),
    connectedAt: now,
    lastSeenAt: now,
  };
  agents.set(agentId, agent);
  await setAgentStatus(agent, "idle");
  return agent;
}

async function callTool(agent: AgentClient, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const tool = String(body.tool ?? "");
  const def = allTools[tool];
  if (!def) throw new Error(`unknown tool: ${tool}`);

  const args = (body.args ?? {}) as Record<string, unknown>;
  const status: AgentConnectionStatus =
    tool === "wait_for_response" || tool === "ask_choice" || tool === "enter_standby"
      ? "waiting"
      : "working";
  await setAgentStatus(agent, status);

  try {
    const result = await withAgentContext(
      { agentId: agent.agentId, boundSessionId: agent.boundSessionId },
      () => withSessionContext(agent.boundSessionId, () => def.handler(args)),
    );
    await setAgentStatus(agent, "idle");
    return result;
  } catch (error) {
    await setAgentStatus(agent, "idle");
    throw error;
  }
}

async function handleWsMessage(client: WebClient, raw: string): Promise<void> {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return;
  }

  const event = String(parsed.event ?? "");
  const sessionId = String(parsed.sessionId ?? client.openSessionId ?? "default");

  if (event === "open_session" || event === "switch_session") {
    const id = String(parsed.id ?? parsed.sessionId ?? "default");
    await ensureSession(id);
    client.openSessionId = id;
    await touchSession(id, "lastOpenedAt");
    await broadcastSessionsUpdate(id);
    await broadcastPagesUpdate(id);
    await broadcastFavorites(id);
    await broadcastGuidance(id);
    return;
  }

  if (event === "list_sessions") {
    await broadcastSessionsUpdate(client.openSessionId);
    if (client.openSessionId) {
      await broadcastPagesUpdate(client.openSessionId);
      await broadcastFavorites(client.openSessionId);
      await broadcastGuidance(client.openSessionId);
    }
    return;
  }

  if (event === "create_session") {
    const session = await createSession(parsed.title as string | undefined);
    client.openSessionId = session.id;
    await broadcastSessionsUpdate(session.id);
    await broadcastPagesUpdate(session.id);
    return;
  }

  if (event === "delete_session") {
    await deleteSession(String(parsed.id));
    await broadcastSessionsUpdate(client.openSessionId);
    return;
  }

  await withSessionContext(sessionId, async () => {
    if (event === "toggle_favorite") {
      await toggleFavorite(parsed);
      await broadcastFavorites(sessionId);
      return;
    }

    if (event === "activity_log") {
      await appendActivityLog({
        event: String(parsed.activity ?? "unknown"),
        pageId: typeof parsed.pageId === "string" ? parsed.pageId : undefined,
        payload: parsed.payload,
      });
      return;
    }

    if (event === "get_favorites") {
      await broadcastFavorites(sessionId);
      return;
    }

    if (event === "qa_history_append") {
      await appendQaHistory({
        question: String(parsed.question ?? ""),
        answer: String(parsed.answer ?? ""),
        model: String(parsed.model ?? "unknown"),
        timestamp: Date.now(),
      });
      return;
    }

    if (event) {
      await pushEvent(parsed as Record<string, unknown> & { event: string }, sessionId);
    }
  });
}

async function handleApi(req: http.IncomingMessage, res: http.ServerResponse, path: string): Promise<boolean> {
  const method = req.method ?? "GET";

  if (path === "/health" || path === "/__health") {
    json(res, 200, { ok: true, port: PORT, uptimeMs: Date.now() - serverStartedAt });
    return true;
  }

  if (path === "/api/sessions" && method === "GET") {
    json(res, 200, { sessions: await listSessions() });
    return true;
  }

  if (path === "/api/sessions" && method === "POST") {
    const body = await readBody(req);
    const session = await createSession(body.title as string | undefined);
    await broadcastSessionsUpdate(session.id);
    json(res, 200, { session });
    return true;
  }

  const sessionMatch = path.match(/^\/api\/sessions\/([^/]+)(?:\/([^/]+))?$/);
  if (sessionMatch) {
    const sessionId = decodeURIComponent(sessionMatch[1]);
    const resource = sessionMatch[2];
    await ensureSession(sessionId);

    if (!resource && method === "GET") {
      json(res, 200, { session: await readMeta(sessionId) });
      return true;
    }
    if (!resource && method === "PATCH") {
      const body = await readBody(req);
      if (typeof body.title === "string") await updateSessionTitle(sessionId, body.title);
      await broadcastSessionsUpdate(sessionId);
      json(res, 200, { session: await readMeta(sessionId) });
      return true;
    }
    if (!resource && method === "DELETE") {
      await deleteSession(sessionId);
      await broadcastSessionsUpdate();
      json(res, 200, { ok: true });
      return true;
    }
    if (resource === "pages" && method === "GET") {
      json(res, 200, { pages: await readData<unknown[]>("pages.json", sessionId) });
      return true;
    }
    if (resource === "favorites" && method === "GET") {
      json(res, 200, { favorites: await readData<unknown[]>("favorites.json", sessionId) });
      return true;
    }
    if (resource === "guidance" && method === "GET") {
      json(res, 200, { guidance: await readData<Record<string, unknown>>("guidance.json", sessionId) });
      return true;
    }
    if (resource === "wrong-answers" && method === "GET") {
      json(res, 200, { wrong_answers: await readData<unknown[]>("wrong_answers.json", sessionId) });
      return true;
    }
  }

  if (path === "/api/agent-connections" && method === "POST") {
    const agent = await registerAgent(await readBody(req));
    json(res, 200, { agentId: agent.agentId, boundSessionId: agent.boundSessionId });
    return true;
  }

  const heartbeatMatch = path.match(/^\/api\/agent-connections\/([^/]+)\/heartbeat$/);
  if (heartbeatMatch && method === "POST") {
    const agentId = decodeURIComponent(heartbeatMatch[1]);
    const agent = agents.get(agentId);
    if (!agent) {
      json(res, 404, { error: "agent not found" });
      return true;
    }
    await setAgentStatus(agent, "idle");
    json(res, 200, { ok: true });
    return true;
  }

  const toolMatch = path.match(/^\/api\/agent-connections\/([^/]+)\/tools$/);
  if (toolMatch && method === "POST") {
    const agentId = decodeURIComponent(toolMatch[1]);
    const agent = agents.get(agentId);
    if (!agent) {
      json(res, 404, { error: "agent not found" });
      return true;
    }
    const result = await callTool(agent, await readBody(req));
    await broadcastPagesUpdate(agent.boundSessionId);
    json(res, 200, result);
    return true;
  }

  return false;
}

function serveStatic(req: http.IncomingMessage, res: http.ServerResponse, path: string): void {
  const safePath = normalize(path).replace(/^(\.\.[/\\])+/, "").replace(/\\/g, "/");
  const root = WEB_DIST;

  if (!existsSync(root)) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(
      "<!doctype html><meta charset='utf-8'><title>MoeReview</title>" +
        "<body style='font-family:-apple-system,sans-serif;padding:2rem'>" +
        "<h2>MoeReview Hub is running.</h2>" +
        "<p>Web frontend not built yet. Run <code>npm run build</code> in <code>web/</code>.</p>" +
        `<p>WebSocket endpoint: <code>ws://localhost:${PORT}/ws</code></p>` +
        "</body>",
    );
    return;
  }

  let filePath = join(root, safePath);
  stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) filePath = join(root, "index.html");
    readFile(filePath, (readErr, data) => {
      if (readErr) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      res.writeHead(200, { "Content-Type": MIME[extname(filePath)] || "application/octet-stream" });
      res.end(data);
    });
  });
}

export async function startHttpWsServer(): Promise<http.Server> {
  await initSessions();

  const httpServer = http.createServer((req, res) => {
    const path = decodeURIComponent((req.url || "/").split("?")[0]);
    void handleApi(req, res, path)
      .then((handled) => {
        if (!handled) serveStatic(req, res, path);
      })
      .catch((error) => {
        json(res, 500, { error: error instanceof Error ? error.message : "failed" });
      });
  });

  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });
  wss.on("connection", (ws) => {
    const client: WebClient = { id: makeId("web"), ws };
    webClients.set(client.id, client);
    void broadcastSessionsUpdate();

    ws.on("message", (data) => {
      void handleWsMessage(client, data.toString()).catch((error) => {
        console.error("[moereview] WS message failed:", error);
      });
    });
    ws.on("close", () => webClients.delete(client.id));
    ws.on("error", () => webClients.delete(client.id));
  });

  setInterval(() => {
    const now = Date.now();
    for (const agent of agents.values()) {
      if (now - agent.lastSeenAt <= AGENT_STALE_MS) continue;
      agents.delete(agent.agentId);
      void clearAgentConnection(agent.agentId)
        .then(() => broadcastSessionsUpdate(agent.boundSessionId))
        .catch((error) => console.error("[moereview] stale agent cleanup failed:", error));
    }
  }, 10_000).unref();

  httpServer.listen(PORT, () => {
    console.error(`[moereview] Hub listening on http://localhost:${PORT}`);
  });

  httpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`[moereview] Port ${PORT} is already in use. Stop the existing process or set MOEREVIEW_HUB_PORT.`);
    } else {
      console.error("[moereview] Hub server error:", err.message);
    }
  });

  return httpServer;
}
