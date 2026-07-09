/**
 * ExamForge MCP Server entry point.
 *
 * Wires up all 14 tools to the MCP stdio transport for the Agent, and starts
 * the HTTP + WebSocket server that bridges Agent commands to the browser.
 *
 * Usage:
 *   - dev:  npm run dev   (tsx watch)
 *   - prod: npm run build && npm start
 *
 * In an MCP client (Trae / Claude Desktop / Cursor), point the command to:
 *   node /path/to/mcp-server/dist/index.js
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { execSync } from "node:child_process";

import { renderTools } from "./tools/render.js";
import { interactionTools } from "./tools/interaction.js";
import { dataTools } from "./tools/data.js";
import { executionTools } from "./tools/execution.js";
import { startHttpWsServer } from "./ws/server.js";
import { initStorage } from "./state/persistence.js";
import { initSessions } from "./state/sessions.js";

/**
 * 单例保障:杀掉所有跑 mcp-server/dist/index.js 的旧 node 进程(排除自己)。
 * Codex 每次新会话 spawn 新 MCP Server,旧的不会被自动清理,
 * 导致端口冲突 + 前端 WS 连旧进程而 Agent 工具在新进程执行(内存隔离,消息发不到前端)。
 * 只杀 CommandLine 含 "mcp-server" 和 "index.js" 的 node 进程,不误杀其他。
 */
function killStaleInstances(): void {
  const currentPid = process.pid;
  try {
    if (process.platform === "win32") {
      const output = execSync(
        'wmic process where "name=\'node.exe\'" get ProcessId,CommandLine /format:list',
        { encoding: "utf-8", timeout: 5000, windowsHide: true }
      );
      // list 格式按空行分块,每块含 CommandLine=xxx 和 ProcessId=xxx
      const blocks = output.split(/\r?\n\r?\n/);
      for (const block of blocks) {
        const cmdMatch = block.match(/CommandLine=(.+)/);
        const pidMatch = block.match(/ProcessId=(\d+)/);
        if (!cmdMatch || !pidMatch) continue;
        const cmdLine = cmdMatch[1].trim();
        const pid = parseInt(pidMatch[1], 10);
        if (pid !== currentPid && cmdLine.includes("mcp-server") && cmdLine.includes("index.js")) {
          try {
            process.kill(pid);
            console.error(`[examforge] Killed stale instance PID ${pid}`);
          } catch {
            // 进程可能已退出
          }
        }
      }
    } else {
      // Linux/Mac: pgrep -a -f 输出 "PID COMMAND..."
      try {
        const output = execSync("pgrep -a -f node", { encoding: "utf-8", timeout: 5000 });
        for (const line of output.split("\n")) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const pid = parseInt(trimmed.split(/\s+/)[0], 10);
          if (pid && pid !== currentPid && trimmed.includes("mcp-server") && trimmed.includes("index.js")) {
            try {
              process.kill(pid, "SIGTERM");
              console.error(`[examforge] Killed stale instance PID ${pid}`);
            } catch {
              // 忽略
            }
          }
        }
      } catch {
        // pgrep 无匹配返回非零,忽略
      }
    }
  } catch {
    // 忽略所有错误,继续启动
  }
}

/**
 * 强制释放 Web UI 端口。
 *
 * 只允许一个 ExamForge WebSocket 服务监听 3456。否则浏览器可能连到旧进程,
 * 而 Agent 工具调用落到新进程,表现就是"Agent 说已渲染,前端却没东西"。
 */
function killPortOwner(port: number): void {
  const currentPid = process.pid;
  try {
    if (process.platform === "win32") {
      const output = execSync(`netstat -ano -p tcp | findstr :${port}`, {
        encoding: "utf-8",
        timeout: 5000,
        windowsHide: true,
      });
      const pids = new Set<number>();
      for (const line of output.split(/\r?\n/)) {
        if (!line.includes("LISTENING")) continue;
        const parts = line.trim().split(/\s+/);
        const pid = Number(parts[parts.length - 1]);
        if (Number.isInteger(pid) && pid > 0 && pid !== currentPid) {
          pids.add(pid);
        }
      }
      for (const pid of pids) {
        try {
          process.kill(pid);
          console.error(`[examforge] Killed process PID ${pid} owning port ${port}`);
        } catch {
          // 进程可能已退出或无权限,继续启动并让 listen error 兜底。
        }
      }
      return;
    }

    const output = execSync(`lsof -ti tcp:${port} -sTCP:LISTEN`, {
      encoding: "utf-8",
      timeout: 5000,
    });
    for (const raw of output.split(/\r?\n/)) {
      const pid = Number(raw.trim());
      if (!Number.isInteger(pid) || pid <= 0 || pid === currentPid) continue;
      try {
        process.kill(pid, "SIGTERM");
        console.error(`[examforge] Killed process PID ${pid} owning port ${port}`);
      } catch {
        // 忽略
      }
    }
  } catch {
    // netstat/lsof 无匹配时会返回非零,这是正常情况。
  }
}

/** Human-readable descriptions shown to the Agent in the tool list. */
const TOOL_DESCRIPTIONS: Record<string, string> = {
  // Render class (Agent -> frontend)
  show_card:
    "Render a knowledge card to the main content area. Content uses extended Markdown (math, code, PDF, callouts, collapsible sections). Replaces any current card.",
  clear_board: "Clear the main content area.",
  show_quiz:
    "Render a set of quiz questions and enter quiz mode. Supports sequential (one-by-one) and batch modes. Question types: choice, fill, short_answer, code.",
  show_result:
    "Render quiz results after show_quiz: per-question correctness, explanation, user answer, and summary stats.",
  update_dashboard:
    "Update the sidebar dashboard with widgets. Widget types: stat, list, text, progress. You decide what to show.",
  set_progress: "Set the top global progress bar (0-100%) with an optional label.",
  set_session_title: "Name the current review session (e.g. the subject name).",
  show_toast: "Show a lightweight toast notification. type: info | success | warning | error.",
  create_pages:
    "Append multiple immutable learning pages at once. Use this to lay out a lesson as several pages, e.g. concepts first, quiz next.",

  // Interaction class (frontend -> Agent)
  wait_for_response:
    "Block until the user takes an action (submit quiz answers, send a message, give feedback), then return all queued messages at once. Does NOT burn tokens while waiting — the call wakes instantly when the user acts. Returns an array of messages (may be empty on timeout). Message types: quiz_answer, message, feedback, quiz_action, review_request.",
  ask_choice:
    "Pop up a choice dialog and return the user's selection. Use for quick branching decisions (e.g. 'understood / review / skip').",

  // Data-read class (Agent queries local persisted data)
  get_wrong_answers:
    "Read the current session's wrong-answer book. Filter by chapter and/or since-date. Returns questions the user got wrong or skipped.",
  get_history: "Read the current session's recent learning history (cards shown, quizzes done, timestamps).",
  get_qa_history: "Read the current session's custom-model Q&A history (questions asked to the direct LLM channel).",
  get_pages:
    "Read the current session's append-only learning page timeline, including titles, summaries, kinds, and page content.",
  get_activity_log:
    "Read passive frontend activity logs such as page navigation and answer peeking. These logs do not wake the Agent by default.",

  // Execution class
  run_code: "Execute code in a local sandbox for programming-question judging. Languages: python, javascript, java, c, cpp. Enforced: 3s timeout, 256MB memory, no network, no file writes, stdlib only.",
};

/** Merge all tool registries into one map. */
const allTools = {
  ...renderTools,
  ...interactionTools,
  ...dataTools,
  ...executionTools,
};

async function main(): Promise<void> {
  // 单例保障:杀掉旧的 examforge 进程,避免端口冲突和 WS 连接错位。
  // 必须在 startHttpWsServer() 之前执行,确保新进程能拿到 3456 端口。
  killStaleInstances();
  killPortOwner(3456);

  // 启动 HTTP + WebSocket 服务(托管前端 + 桥接 Agent 与浏览器)。
  // 重要:HTTP 启动失败不能让整个进程崩掉——MCP stdio 通信不依赖 HTTP,
  // Agent 工具仍可用(只是前端打不开)。所以用 try/catch 降级。
  try {
    startHttpWsServer();
  } catch (err) {
    console.error("[examforge] HTTP/WS server failed to start:", err);
    console.error("[examforge] Continuing without web UI. MCP tools still work.");
  }

  // 初始化会话:确保 sessions/ 目录与 default 会话存在,
  // 并把 currentSessionId 绑定到最近使用的会话(若无则 "default")。
  // 必须在 initStorage() 之前,以便其为当前激活会话创建数据文件。
  await initSessions();

  // 初始化本地数据持久化:为当前会话创建数据文件。
  await initStorage();

  // Create MCP server over stdio.
  const server = new McpServer({
    name: "examforge",
    version: "0.1.0",
  });

  // 注册所有工具。inputSchema 用 zod schema,MCP SDK 运行时自动校验。
  // 类型断言绕过泛型推断(McpServer 的泛型无法从 Record<string, { schema, handler }> 精确推断)。
  for (const [name, def] of Object.entries(allTools)) {
    const description = TOOL_DESCRIPTIONS[name] ?? `${name} tool.`;
    server.registerTool(
      name,
      { description, inputSchema: def.schema } as never,
      (async (args: Record<string, unknown>) => {
        const result = await def.handler(args);
        return {
          content: [{ type: "text" as const, text: JSON.stringify(result, null, 2) }],
        };
      }) as never,
    );
  }

  // Connect over stdio — this is the channel the Agent speaks.
  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Log to stderr only (stdout is reserved for MCP protocol).
  console.error(`[examforge] MCP server ready. ${Object.keys(allTools).length} tools registered.`);
}

main().catch((err) => {
  console.error("[examforge] Fatal:", err);
  process.exit(1);
});
