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
import { clearSessionRuntimeState, pushEvent } from "../state/store.js";
import {
  BINDING_PROTOCOL_VERSION,
  ConversationBindingError,
  consumeSessionClaimCode,
  createConversationBinding,
  createSessionClaimCode,
  getConversationBinding,
  listConversationBindings,
  markBindingConnected,
  markBindingDisconnected,
  replaceActiveBindingForSession,
  replaceBindingsForSession,
  resolveConversationBinding,
  type ConversationBinding,
  type BindingEcho,
} from "../state/bindings.js";
import {
  clearAgentConnection,
  createSession,
  deleteSession,
  ensureSession,
  initSessions,
  listSessions,
  readMeta,
  touchSession,
  updateAgentConnection,
  updateSessionTitle,
  withSessionContext,
  getActiveSessionId,
  type AgentConnectionStatus,
  type SessionMeta,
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
  let sessionId = "";
  if (typeof command.sessionId === "string") {
    sessionId = command.sessionId;
  } else {
    try {
      sessionId = getActiveSessionId();
    } catch {
      sessionId = "";
    }
  }
  const payload = { ...command, sessionId };
  for (const client of webClients.values()) {
    if (!sessionId || !client.openSessionId || client.openSessionId === sessionId) {
      send(client, payload);
    }
  }
}

function isLiveStatus(status: string | undefined): boolean {
  return status === "idle" || status === "waiting" || status === "working";
}

function statusForBinding(binding: ConversationBinding | undefined): AgentConnectionStatus {
  if (!binding) return "offline";
  if (binding.status === "deleted" || binding.status === "replaced") return "offline";
  if (binding.status === "disconnected") return "disconnected";
  if (!binding.agentId) return "disconnected";
  const agent = agents.get(binding.agentId);
  if (!agent) return "disconnected";
  if (Date.now() - agent.lastSeenAt > AGENT_STALE_MS) return "disconnected";
  return "idle";
}

function shortKey(conversationKey: string | undefined): string | undefined {
  if (!conversationKey) return undefined;
  if (conversationKey.length <= 14) return conversationKey;
  return `${conversationKey.slice(0, 10)}...${conversationKey.slice(-4)}`;
}

async function listSessionsWithConnection(): Promise<SessionMeta[]> {
  const [sessions, bindings] = await Promise.all([listSessions(), listConversationBindings()]);
  return sessions.map((session) => {
    const binding = bindings.find(
      (item) => item.sessionId === session.id && item.status !== "deleted" && item.status !== "replaced",
    );
    const diagnosticBinding = binding ?? bindings.find((item) => item.sessionId === session.id);
    const status = statusForBinding(binding);
    return {
      ...session,
      agentConnection: diagnosticBinding
        ? {
            ...(session.agentConnection ?? { status }),
            status: isLiveStatus(session.agentConnection?.status) && status === "idle"
              ? session.agentConnection?.status ?? status
              : status,
            bindingState: diagnosticBinding.status,
            agentId: binding?.agentId,
            conversationKey: shortKey(diagnosticBinding.conversationKey),
            clientName: diagnosticBinding.clientName,
            lastSeenAt: diagnosticBinding.lastSeenAt,
          }
        : { status: "offline" },
    };
  });
}

export async function broadcastSessionsUpdate(_reasonSessionId?: string): Promise<void> {
  const sessions = await listSessionsWithConnection();
  for (const client of webClients.values()) {
    send(client, {
      tool: "sessions_update",
      sessions,
      currentId: client.openSessionId ?? "",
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
  const binding = meta?.agentConnection?.conversationKey
    ? await getConversationBinding(meta.agentConnection.conversationKey)
    : null;
  broadcast({
    tool: "agent_status_update",
    sessionId,
    status: meta?.agentConnection?.status ?? "offline",
    bindingState: binding?.status ?? meta?.agentConnection?.bindingState,
    agentId: meta?.agentConnection?.agentId,
    conversationKey: shortKey(meta?.agentConnection?.conversationKey),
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
    bindingProtocolVersion: BINDING_PROTOCOL_VERSION,
    webClients: webClients.size,
    agents: Array.from(agents.values()).map((agent) => ({
      agentId: agent.agentId,
      clientName: agent.clientName,
      connectedAt: agent.connectedAt,
      lastSeenAt: agent.lastSeenAt,
    })),
    uptimeMs: Date.now() - serverStartedAt,
  };
}

async function activateBindingForAgent(agent: AgentClient, binding: ConversationBinding): Promise<ConversationBinding> {
  const connected = await markBindingConnected(binding.conversationKey, agent.agentId, agent.clientName);
  agent.lastSeenAt = Date.now();
  await updateAgentConnection(binding.sessionId, {
    status: "idle",
    bindingState: connected.status,
    agentId: agent.agentId,
    conversationKey: binding.conversationKey,
    clientName: agent.clientName,
    connectedAt: agent.connectedAt,
    lastSeenAt: agent.lastSeenAt,
  });
  await broadcastAgentStatus(binding.sessionId);
  return connected;
}

export async function bindAgentToConversation(
  agentId: string,
  conversationKey: string,
  expectedSessionId?: string,
): Promise<{ conversationKey: string; sessionId: string; bindingState: ConversationBinding["status"] }> {
  const agent = agents.get(agentId);
  if (!agent) throw new Error(`agent not found: ${agentId}`);
  const { binding } = await resolveConversationBinding({ conversationKey, expectedSessionId });
  if (binding.status === "active" && binding.agentId && binding.agentId !== agent.agentId) {
    throw new ConversationBindingError("BINDING_REPLACED", "this conversation is controlled by another Agent connection");
  }
  const connected = await activateBindingForAgent(agent, binding);
  return { conversationKey: connected.conversationKey, sessionId: connected.sessionId, bindingState: connected.status };
}

async function disconnectSessionAgent(sessionId: string): Promise<void> {
  const meta = await readMeta(sessionId);
  const oldAgentId = meta?.agentConnection?.agentId;
  if (oldAgentId) await markBindingDisconnected(oldAgentId);
  await updateAgentConnection(sessionId, {
    status: "disconnected",
    bindingState: "disconnected",
    lastSeenAt: Date.now(),
  });
  await broadcastAgentStatus(sessionId);
}

async function setAgentStatus(
  agent: AgentClient,
  binding: ConversationBinding,
  status: AgentConnectionStatus,
): Promise<void> {
  agent.lastSeenAt = Date.now();
  await updateAgentConnection(binding.sessionId, {
    status,
    bindingState: binding.status,
    agentId: agent.agentId,
    conversationKey: binding.conversationKey,
    clientName: agent.clientName,
    connectedAt: agent.connectedAt,
    lastSeenAt: agent.lastSeenAt,
  });
  await broadcastAgentStatus(binding.sessionId);
}

async function touchAgentHeartbeat(agent: AgentClient): Promise<void> {
  agent.lastSeenAt = Date.now();
}

export async function startConversationForAgent(
  agentId: string,
  title?: string,
  taskSummary?: string,
): Promise<{ conversationKey: string; sessionId: string; bindingState: ConversationBinding["status"]; receiptPath: string }> {
  const agent = agents.get(agentId);
  if (!agent) throw new Error(`agent not found: ${agentId}`);
  const session = await createSession(title);
  const binding = await createConversationBinding({
    sessionId: session.id,
    title: title ?? session.title,
    clientName: agent.clientName,
    taskSummary,
    workspace: process.cwd(),
  });
  const connected = await activateBindingForAgent(agent, binding);
  return {
    conversationKey: connected.conversationKey,
    sessionId: connected.sessionId,
    bindingState: connected.status,
    receiptPath: `~/.moereview/conversations/${connected.conversationKey}.json`,
  };
}

export async function claimSessionForAgent(
  agentId: string,
  code: string,
  title?: string,
  taskSummary?: string,
): Promise<{ conversationKey: string; sessionId: string; bindingState: ConversationBinding["status"]; receiptPath: string }> {
  const agent = agents.get(agentId);
  if (!agent) throw new Error(`agent not found: ${agentId}`);
  const claim = await consumeSessionClaimCode(code);
  const session = await ensureSession(claim.sessionId);
  const meta = await readMeta(session.id);
  await replaceBindingsForSession(session.id, ["active", "disconnected"]);
  const oldAgentId = meta?.agentConnection?.agentId;
  if (oldAgentId) await clearAgentConnection(oldAgentId);
  const binding = await createConversationBinding({
    sessionId: session.id,
    title: title ?? session.title,
    clientName: agent.clientName,
    taskSummary,
    workspace: process.cwd(),
  });
  const connected = await activateBindingForAgent(agent, binding);
  await broadcastSessionsUpdate(session.id);
  return {
    conversationKey: connected.conversationKey,
    sessionId: connected.sessionId,
    bindingState: connected.status,
    receiptPath: `~/.moereview/conversations/${connected.conversationKey}.json`,
  };
}

async function registerAgent(body: Record<string, unknown>): Promise<AgentClient> {
  const agentId = makeId("agent");
  const now = Date.now();
  const agent: AgentClient = {
    agentId,
    clientName: String(body.clientName ?? "MCP Agent"),
    connectedAt: now,
    lastSeenAt: now,
  };
  agents.set(agentId, agent);
  return agent;
}

async function callTool(agent: AgentClient, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const tool = String(body.tool ?? "");
  const def = allTools[tool];
  if (!def) throw new Error(`unknown tool: ${tool}`);

  const args = (body.args ?? {}) as Record<string, unknown>;
  const unboundTools = new Set([
    "start_conversation",
    "claim_session",
    "inspect_conversation_receipts",
    "list_sessions",
    "get_connection_status",
    "run_code",
  ]);
  const readOnlyBindingTools = new Set(["prepare_turn", "get_binding_status"]);

  if (unboundTools.has(tool)) {
    return withAgentContext({ agentId: agent.agentId }, () => def.handler(args));
  }

  const rawConversationKey = typeof args.conversationKey === "string" ? args.conversationKey : "";
  const expectedSessionId = typeof args.expectedSessionId === "string" ? args.expectedSessionId : undefined;
  let binding: ConversationBinding;
  let bindingEcho: BindingEcho;
  try {
    const resolved = await resolveConversationBinding({
      conversationKey: rawConversationKey,
      expectedSessionId,
    });
    binding = resolved.binding;
    bindingEcho = resolved.bindingEcho;

    if (binding.status === "active" && binding.agentId && binding.agentId !== agent.agentId) {
      throw new ConversationBindingError(
        "BINDING_REPLACED",
        "this MoeReview conversation is controlled by another Agent connection",
      );
    }
    if (!readOnlyBindingTools.has(tool)) {
      binding = await activateBindingForAgent(agent, binding);
      bindingEcho = {
        conversationKey: binding.conversationKey,
        sessionId: binding.sessionId,
        sessionTitle: binding.title,
        bindingState: binding.status,
      };
    }
  } catch (error) {
    if (error instanceof ConversationBindingError) {
      return {
        ok: false,
        executed: false,
        errorCode: error.code,
        error: error.message,
      };
    }
    throw error;
  }

  if (readOnlyBindingTools.has(tool)) {
    const context =
      binding.status === "active"
        ? { agentId: agent.agentId, conversationKey: binding.conversationKey, boundSessionId: binding.sessionId }
        : { agentId: agent.agentId, conversationKey: binding.conversationKey };
    const result = await withAgentContext(
      context,
      () => (context.boundSessionId ? withSessionContext(context.boundSessionId, () => def.handler(args)) : def.handler(args)),
    );
    return {
      ...result,
      bindingEcho,
      bindingProtocolVersion: BINDING_PROTOCOL_VERSION,
    };
  }

  const status: AgentConnectionStatus =
    tool === "wait_for_response" || tool === "ask_choice" || tool === "enter_standby"
      ? "waiting"
      : "working";
  await setAgentStatus(agent, binding, status);

  try {
    const result = await withAgentContext(
      { agentId: agent.agentId, conversationKey: binding.conversationKey, boundSessionId: binding.sessionId },
      () => withSessionContext(binding.sessionId, () => def.handler(args)),
    );
    await setAgentStatus(agent, binding, "idle");
    return {
      ...result,
      bindingEcho,
      bindingProtocolVersion: BINDING_PROTOCOL_VERSION,
    };
  } catch (error) {
    await setAgentStatus(agent, binding, "idle");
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
  const sessionId = String(parsed.sessionId ?? client.openSessionId ?? "");

  if (event === "open_session" || event === "switch_session") {
    const id = String(parsed.id ?? parsed.sessionId ?? "");
    if (!id) return;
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
    try {
      const id = String(parsed.id);
      await deleteSession(id);
      clearSessionRuntimeState(id);
      await broadcastSessionsUpdate(client.openSessionId);
    } catch (error) {
      send(client, {
        tool: "show_toast",
        toastType: "error",
        text: error instanceof Error ? error.message : "failed to delete session",
      });
    }
    return;
  }

  if (event === "create_claim_code") {
    try {
      const id = String(parsed.id ?? sessionId);
      const force = parsed.force === true;
      await ensureSession(id);
      const meta = await readMeta(id);
      if (!force && ["idle", "waiting", "working"].includes(meta?.agentConnection?.status ?? "")) {
        throw new Error("session already has an active Agent");
      }
      if (force) {
        await replaceActiveBindingForSession(id);
        await disconnectSessionAgent(id);
      }
      const claim = await createSessionClaimCode(id, force);
      await broadcastSessionsUpdate(id);
      send(client, { tool: "claim_code_created", sessionId: id, code: claim.code, expiresAt: claim.expiresAt, force });
    } catch (error) {
      send(client, {
        tool: "show_toast",
        toastType: "error",
        text: error instanceof Error ? error.message : "failed to create claim code",
      });
    }
    return;
  }

  if (event === "disconnect_agent") {
    try {
      const id = String(parsed.id ?? sessionId);
      if (!id) throw new Error("sessionId is required");
      await ensureSession(id);
      await replaceActiveBindingForSession(id);
      await disconnectSessionAgent(id);
      await broadcastSessionsUpdate(id);
      send(client, { tool: "show_toast", toastType: "success", text: "Agent disconnected." });
    } catch (error) {
      send(client, {
        tool: "show_toast",
        toastType: "error",
        text: error instanceof Error ? error.message : "failed to disconnect Agent",
      });
    }
    return;
  }

  if (!sessionId) {
    send(client, {
      tool: "show_toast",
      toastType: "warning",
      text: "Select a MoeReview session before sending this action.",
    });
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
    json(res, 200, { sessions: await listSessionsWithConnection() });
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

    if (!resource && method === "GET") {
      await ensureSession(sessionId);
      json(res, 200, { session: await readMeta(sessionId) });
      return true;
    }
    if (!resource && method === "PATCH") {
      await ensureSession(sessionId);
      const body = await readBody(req);
      if (typeof body.title === "string") await updateSessionTitle(sessionId, body.title);
      await broadcastSessionsUpdate(sessionId);
      json(res, 200, { session: await readMeta(sessionId) });
      return true;
    }
    if (!resource && method === "DELETE") {
      await deleteSession(sessionId);
      clearSessionRuntimeState(sessionId);
      await broadcastSessionsUpdate();
      json(res, 200, { ok: true });
      return true;
    }
    if (resource === "pages" && method === "GET") {
      await ensureSession(sessionId);
      json(res, 200, { pages: await readData<unknown[]>("pages.json", sessionId) });
      return true;
    }
    if (resource === "favorites" && method === "GET") {
      await ensureSession(sessionId);
      json(res, 200, { favorites: await readData<unknown[]>("favorites.json", sessionId) });
      return true;
    }
    if (resource === "guidance" && method === "GET") {
      await ensureSession(sessionId);
      json(res, 200, { guidance: await readData<Record<string, unknown>>("guidance.json", sessionId) });
      return true;
    }
    if (resource === "wrong-answers" && method === "GET") {
      await ensureSession(sessionId);
      json(res, 200, { wrong_answers: await readData<unknown[]>("wrong_answers.json", sessionId) });
      return true;
    }
    if (resource === "claim-code" && method === "POST") {
      await ensureSession(sessionId);
      const body = await readBody(req);
      const force = body.force === true;
      const meta = await readMeta(sessionId);
      if (!force && ["idle", "waiting", "working"].includes(meta?.agentConnection?.status ?? "")) {
        json(res, 409, { error: "session already has an active Agent" });
        return true;
      }
      if (force) {
        await replaceActiveBindingForSession(sessionId);
        await disconnectSessionAgent(sessionId);
      }
      const claim = await createSessionClaimCode(sessionId, force);
      await broadcastSessionsUpdate(sessionId);
      json(res, 200, { code: claim.code, sessionId: claim.sessionId, expiresAt: claim.expiresAt, force: claim.force });
      return true;
    }
    if (resource === "disconnect-agent" && method === "POST") {
      await ensureSession(sessionId);
      await replaceActiveBindingForSession(sessionId);
      await disconnectSessionAgent(sessionId);
      await broadcastSessionsUpdate(sessionId);
      json(res, 200, { ok: true });
      return true;
    }
  }

  if (path === "/api/agent-connections" && method === "POST") {
    const agent = await registerAgent(await readBody(req));
    json(res, 200, { agentId: agent.agentId, bindingProtocolVersion: BINDING_PROTOCOL_VERSION });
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
    await touchAgentHeartbeat(agent);
    json(res, 200, { ok: true, bindingProtocolVersion: BINDING_PROTOCOL_VERSION });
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
    const echo = result.bindingEcho as { sessionId?: string } | undefined;
    if (echo?.sessionId) await broadcastPagesUpdate(echo.sessionId);
    json(res, 200, result);
    return true;
  }

  return false;
}

function serveStatic(req: http.IncomingMessage, res: http.ServerResponse, path: string, staticDir?: string): void {
  const safePath = normalize(path).replace(/^(\.\.[/\\])+/, "").replace(/\\/g, "/");
  const root = staticDir ?? WEB_DIST;
  const portForHint = typeof staticDir === "string" ? "<dynamic>" : PORT;

  if (!existsSync(root)) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(
      "<!doctype html><meta charset='utf-8'><title>MoeReview</title>" +
        "<body style='font-family:-apple-system,sans-serif;padding:2rem'>" +
        "<h2>MoeReview Hub is running.</h2>" +
        "<p>Web frontend not built yet. Run <code>npm run build</code> in <code>web/</code>.</p>" +
        `<p>WebSocket endpoint: <code>ws://localhost:${portForHint}/ws</code></p>` +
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

export interface HubOptions {
  port?: number;
  staticDir?: string;
  host?: string;
}

export interface HubHandle {
  server: http.Server;
  close: () => Promise<void>;
}

export async function startHttpWsServer(opts: HubOptions = {}): Promise<HubHandle> {
  await initSessions();

  const port = opts.port ?? PORT;
  const host = opts.host ?? "127.0.0.1";
  const staticDir = opts.staticDir ?? WEB_DIST;

  const httpServer = http.createServer((req, res) => {
    const path = decodeURIComponent((req.url || "/").split("?")[0]);
    void handleApi(req, res, path)
      .then((handled) => {
        if (!handled) serveStatic(req, res, path, staticDir);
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

  const staleTimer = setInterval(() => {
    const now = Date.now();
    for (const agent of agents.values()) {
      if (now - agent.lastSeenAt <= AGENT_STALE_MS) continue;
      agents.delete(agent.agentId);
      void markBindingDisconnected(agent.agentId)
        .then(() => clearAgentConnection(agent.agentId))
        .then(() => broadcastSessionsUpdate())
        .catch((error) => console.error("[moereview] stale agent cleanup failed:", error));
    }
  }, 10_000).unref();

  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(port, host, () => {
      httpServer.removeListener("error", reject);
      console.error(`[moereview] Hub listening on http://${host}:${port}`);
      resolve();
    });
  });

  const close = async (): Promise<void> => {
    clearInterval(staleTimer);
    await new Promise<void>((resolve) => {
      wss.close((err) => (err ? resolve() : resolve()));
    });
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });
  };

  return { server: httpServer, close };
}
