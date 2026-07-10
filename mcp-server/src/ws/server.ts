/**
 * HTTP + WebSocket server.
 *
 * - HTTP serves the built web frontend from `web/dist` (best-effort: skips silently
 *   if the directory does not exist, so the MCP server still works during dev).
 * - WebSocket endpoint `/ws` on port 3456 bridges Agent -> browser commands and
 *   browser -> Agent user events.
 *
 * Wire format (JSON text frames):
 *   Server -> Client:  { "tool": "<tool_name>", ...params }
 *   Client -> Server:  { "event": "<event_name>", ...payload }
 */

import http from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { existsSync, readFile, stat } from "node:fs";
import { extname, join, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { appendActivityLog, toggleFavorite, readData } from "../state/persistence.js";
import { pushEvent } from "../state/store.js";
import {
  createSession,
  switchSession,
  listSessions,
  deleteSession,
  getCurrentSessionId,
} from "../state/sessions.js";

const PORT = 3456;
const MAX_BUFFERED_COMMANDS = 50;

// web/dist 的定位:用 __dirname(编译后是 dist/ws/)向上找到项目根,再进 web/dist。
// 必须用 __dirname 而非 process.cwd():Codex 启动 MCP Server 时 cwd 不一定是 mcp-server 目录。
// 层级:dist/ws → dist → mcp-server → MoeReview → web/dist,共 3 级 ".."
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

/** Tracks the single connected browser client (null when none). */
let currentClient: WebSocket | null = null;
/** Commands that arrived while no client was connected; replayed on connect. */
const commandBuffer: unknown[] = [];

/**
 * Broadcast a command to the connected client. If none is connected, buffer it
 * (up to MAX_BUFFERED_COMMANDS) and replay on the next connection. Never throws,
 * never blocks the caller — the Agent keeps running even if the browser is closed.
 */
export function broadcast(command: unknown): void {
  const payload = JSON.stringify(command);
  if (currentClient && currentClient.readyState === WebSocket.OPEN) {
    currentClient.send(payload);
    return;
  }
  // Degrade: buffer for replay. Drop oldest if over capacity.
  commandBuffer.push(command);
  while (commandBuffer.length > MAX_BUFFERED_COMMANDS) {
    commandBuffer.shift();
  }
}

/** 诊断:返回当前 WS 连接状态,供工具 handler 附在返回值里帮助排查"调用成功但前端无变化"。 */
export function getConnectionDiagnostics(): {
  clientConnected: boolean;
  readyState: number | null;
  bufferedCommands: number;
} {
  return {
    clientConnected: currentClient !== null,
    readyState: currentClient ? currentClient.readyState : null,
    bufferedCommands: commandBuffer.length,
  };
}

/** Create and start the HTTP + WebSocket server. Returns the http.Server. */
export function startHttpWsServer(): http.Server {
  const httpServer = http.createServer((req, res) => {
    handleHttp(req, res);
  });

  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  // 端口被占时,wss 也会抛 error,必须处理否则进程崩溃。
  wss.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`[examforge] Port ${PORT} already in use. Web UI disabled, MCP tools still work.`);
    } else {
      console.error("[examforge] WS server error:", err.message);
    }
  });

  wss.on("connection", (ws) => {
    currentClient = ws;
    // Replay buffered commands on (re)connect.
    if (commandBuffer.length > 0) {
      const replay = commandBuffer.splice(0, commandBuffer.length);
      for (const cmd of replay) {
        ws.send(JSON.stringify(cmd));
      }
    }
    ws.on("message", (data) => {
      handleWsMessage(data.toString());
    });
    ws.on("close", () => {
      if (currentClient === ws) {
        currentClient = null;
      }
    });
    ws.on("error", () => {
      // Swallow; close handler will clear currentClient.
    });
  });

  httpServer.listen(PORT, () => {
    // Log to stderr so it doesn't corrupt the stdio MCP channel.
    console.error(`[examforge] HTTP + WebSocket listening on http://localhost:${PORT}`);
  });

  // 端口被占或其他启动错误:不能让进程崩溃。
  // MCP stdio 通信不依赖 HTTP,降级后 Agent 工具仍可用(只是前端打不开)。
  httpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(`[examforge] Port ${PORT} already in use. Web UI disabled, MCP tools still work.`);
    } else {
      console.error("[examforge] HTTP server error:", err.message);
    }
  });

  return httpServer;
}

async function handleWsMessage(raw: string): Promise<void> {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return; // 忽略格式错误的消息帧
  }

  // 收藏切换:前端发 { event: "toggle_favorite", question_id, question, answer }
  if (parsed.event === "toggle_favorite") {
    try {
      await toggleFavorite(parsed);
      // 切换后立即推送最新收藏列表,前端 store 同步更新收藏状态
      await broadcastFavorites();
    } catch (err) {
      console.error("[examforge] toggle_favorite failed:", err);
    }
    return;
  }

  // 纯前端活动日志:翻页/查看答案/展开折叠等只记录,默认不唤醒 Agent。
  if (parsed.event === "activity_log") {
    try {
      await appendActivityLog({
        event: String(parsed.activity ?? "unknown"),
        pageId: typeof parsed.pageId === "string" ? parsed.pageId : undefined,
        payload: parsed.payload,
      });
    } catch (err) {
      console.error("[examforge] activity_log failed:", err);
    }
    return;
  }

  // 获取收藏列表:前端切到收藏 tab 时请求,后端读 favorites.json 推回
  if (parsed.event === "get_favorites") {
    try {
      await broadcastFavorites();
    } catch (err) {
      console.error("[examforge] get_favorites failed:", err);
    }
    return;
  }

  // 即时问答历史追加:前端直连 LLM 完成后,同步一份到 qa_memory.json。
  // 这样 Agent 通过 get_qa_history 能读到即时问答内容,不丢失学习信息。
  // 事件字段:{ question, answer, model }
  if (parsed.event === "qa_history_append") {
    try {
      const { appendQaHistory } = await import("../state/persistence.js");
      await appendQaHistory({
        question: String(parsed.question ?? ""),
        answer: String(parsed.answer ?? ""),
        model: String(parsed.model ?? "unknown"),
        timestamp: Date.now(),
      });
    } catch (err) {
      console.error("[examforge] qa_history_append failed:", err);
    }
    return;
  }

  // 会话管理事件:这些是前端本地管理操作,不入 Agent 队列,
  // 直接处理后通过 sessions_update 推送结果回前端。
  if (parsed.event === "create_session") {
    try {
      await createSession(parsed.title as string | undefined);
    } catch (err) {
      console.error("[examforge] create_session failed:", err);
    }
    await broadcastSessionsUpdate();
    return;
  }

  if (parsed.event === "switch_session") {
    try {
      const newId = parsed.id as string;
      const sessions = await listSessions();
      const target = sessions.find((s) => s.id === newId);
      await switchSession(newId);
      // 方案 1:切换会话后往队列塞一个 session_switch 事件,通知 Agent。
      // Agent 下次 wait_for_response 能拿到这个信号,知道用户切了科目,自己决定是否换思路。
      // 这符合"不干预 Agent 决策"哲学——通知而非替它切换。
      if (target) {
        await pushEvent({
          event: "session_switch",
          to_id: newId,
          to_title: target.title,
        });
      }
    } catch (err) {
      console.error("[examforge] switch_session failed:", err);
    }
    await broadcastSessionsUpdate();
    await broadcastPagesUpdate();
    // 切换会话后推送新会话的收藏列表,避免显示旧会话收藏
    await broadcastFavorites();
    return;
  }

  if (parsed.event === "list_sessions") {
    await broadcastSessionsUpdate();
    await broadcastPagesUpdate();
    return;
  }

  if (parsed.event === "delete_session") {
    try {
      await deleteSession(parsed.id as string);
    } catch (err) {
      console.error("[examforge] delete_session failed:", err);
    }
    await broadcastSessionsUpdate();
    return;
  }

  // 其他事件(quiz_answer / message / feedback / quiz_action 等)推入队列供 Agent 消费
  if (parsed.event) {
    await pushEvent(parsed as Record<string, unknown> & { event: string });
  }
}

/**
 * 推送会话列表与当前激活会话 id 给前端,用于刷新侧边栏。
 */
async function broadcastSessionsUpdate(): Promise<void> {
  const sessions = await listSessions();
  broadcast({ tool: "sessions_update", sessions, currentId: getCurrentSessionId() });
}

/** 推送当前会话的完整分页时间线。 */
async function broadcastPagesUpdate(): Promise<void> {
  const pages = await readData<unknown[]>("pages.json");
  broadcast({ tool: "pages_update", pages });
}

/**
 * 推送当前会话的收藏列表给前端。读取 favorites.json 后通过 favorites_update 推回,
 * 前端 store 接收后用于渲染收藏视图与星标按钮状态。
 */
async function broadcastFavorites(): Promise<void> {
  const favorites = await readData<unknown[]>("favorites.json");
  broadcast({ tool: "favorites_update", favorites });
}

function handleHttp(req: http.IncomingMessage, res: http.ServerResponse): void {
  // SPA fallback: serve index.html for unknown routes, real files otherwise.
  // normalize 在 Windows 上会把 / 转成 \,统一回 / 以便比较。
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
  const safePath = normalize(urlPath).replace(/^(\.\.[/\\])+/, "").replace(/\\/g, "/");

  // Health endpoint.
  if (safePath === "/__health" || safePath === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, port: PORT }));
    return;
  }

  if (safePath === "/api/pages") {
    void readData<unknown[]>("pages.json")
      .then((pages) => {
        res.writeHead(200, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify({ pages }));
      })
      .catch((err) => {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : "failed" }));
      });
    return;
  }

  const root = WEB_DIST;
  if (!existsSync(root)) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(
      "<!doctype html><meta charset='utf-8'><title>ExamForge</title>" +
        "<body style='font-family:-apple-system,sans-serif;padding:2rem'>" +
        "<h2>ExamForge MCP server is running.</h2>" +
        "<p>Web frontend not built yet. Run <code>npm run build</code> in <code>web/</code>.</p>" +
        "<p>WebSocket endpoint: <code>ws://localhost:" + PORT + "/ws</code></p>" +
        "</body>",
    );
    return;
  }

  let filePath = join(root, safePath);
  // Try the file; if missing or it's a directory, fall back to index.html (SPA).
  stat(filePath, (err, stats) => {
    if (err || !stats.isFile()) {
      filePath = join(root, "index.html");
    }
    readFile(filePath, (readErr, data) => {
      if (readErr) {
        res.writeHead(404);
        res.end("Not found");
        return;
      }
      const mime = MIME[extname(filePath)] || "application/octet-stream";
      res.writeHead(200, { "Content-Type": mime });
      res.end(data);
    });
  });
}
