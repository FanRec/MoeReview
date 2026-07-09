/**
 * Render-class tools (Agent -> frontend).
 *
 * Task 1/2/3 scope: `show_toast` is fully implemented end-to-end.
 * The rest are registered as no-op shells so the Agent sees all 14 tools and
 * never fails on "tool not found". They return a clear "not implemented" note;
 * later tasks fill them in.
 *
 * Each tool pushes a `{ tool, ...params }` command over WebSocket to the browser.
 */

import { z } from "zod";
import { broadcast, getConnectionDiagnostics } from "../ws/server.js";
import { setSessionTitle } from "../state/store.js";
import { appendHistory, persistWrongAnswersFromResult } from "../state/persistence.js";
import {
  updateCurrentSessionTitle,
  listSessions,
  getCurrentSessionId,
} from "../state/sessions.js";
import type { ToolHandler } from "./types.js";

/** Schema + handler factory set for render tools. */
export const renderTools: Record<string, { schema: z.ZodTypeAny; handler: ToolHandler }> = {
  show_card: {
    schema: z.object({
      title: z.string().describe("Card title shown in the header."),
      content: z.string().describe("Extended Markdown body of the card."),
    }),
    handler: async (args) => {
      broadcast({ tool: "show_card", title: args.title, content: args.content });
      // 自动追加到历史记录
      await appendHistory({ type: "card", title: args.title, timestamp: Date.now() });
      return { ok: true, message: "card rendered" };
    },
  },

  clear_board: {
    schema: z.object({}).describe("No parameters."),
    handler: async () => {
      broadcast({ tool: "clear_board" });
      return { ok: true, message: "board cleared" };
    },
  },

  show_quiz: {
    schema: z.object({
      mode: z.enum(["sequential", "batch"]).optional().describe("Quiz mode. Defaults to sequential."),
      questions: z
        .array(
          z.object({
            id: z.string(),
            type: z.enum(["choice", "fill", "short_answer", "code"]),
            question: z.string(),
            answer: z.any(),
            options: z.array(z.any()).optional(),
            language: z.string().optional(),
            test_cases: z.array(z.any()).optional(),
          }),
        )
        .describe("Quiz questions."),
    }),
    handler: async (args) => {
      broadcast({ tool: "show_quiz", mode: args.mode ?? "sequential", questions: args.questions });
      // 自动追加到历史记录
      await appendHistory({
        type: "quiz",
        title: `做题 ${args.questions.length}题`,
        timestamp: Date.now(),
      });
      return { ok: true, count: args.questions.length };
    },
  },

  show_result: {
    schema: z.object({
      results: z.array(z.any()),
      summary: z.any().optional(),
    }),
    handler: async (args) => {
      broadcast({ tool: "show_result", results: args.results, summary: args.summary });
      // 自动持久化错题:把 correct=false 的题存入错题本
      await persistWrongAnswersFromResult(args.results, args.summary);
      return { ok: true };
    },
  },

  update_dashboard: {
    schema: z.object({
      widgets: z.array(z.any()),
    }),
    handler: async (args) => {
      broadcast({ tool: "update_dashboard", widgets: args.widgets });
      return { ok: true };
    },
  },

  set_progress: {
    schema: z.object({
      percent: z.number().min(0).max(100),
      label: z.string().optional(),
    }),
    handler: async (args) => {
      broadcast({ tool: "set_progress", percent: args.percent, label: args.label });
      return { ok: true };
    },
  },

  set_session_title: {
    schema: z.object({
      title: z.string(),
    }),
    handler: async (args) => {
      // 同步内存标题(保持 store.ts 内部状态一致)
      setSessionTitle(args.title);
      // 更新当前会话的 meta.json title 字段
      await updateCurrentSessionTitle(args.title);
      broadcast({ tool: "set_session_title", title: args.title });
      // 推送 sessions_update 刷新前端侧边栏
      const sessions = await listSessions();
      broadcast({ tool: "sessions_update", sessions, currentId: getCurrentSessionId() });
      return { ok: true };
    },
  },

  show_toast: {
    schema: z.object({
      text: z.string().describe("Toast message text."),
      toastType: z
        .enum(["info", "success", "warning", "error"])
        .optional()
        .describe("Toast style. Defaults to info."),
    }),
    handler: async (args) => {
      // NOTE: the wire field is `toastType` (not `type`) to avoid clashing with
      // the outer `tool` discriminator. The frontend maps it back.
      broadcast({
        tool: "show_toast",
        text: args.text,
        toastType: args.toastType ?? "info",
      });
      // 附带连接诊断:让 Agent/用户能判断"调用成功但前端无变化"的根因。
      // clientConnected=false 或 readyState≠1(OPEN) 说明前端没连上,消息进了 buffer。
      const diag = getConnectionDiagnostics();
      return {
        ok: true,
        text: args.text,
        toastType: args.toastType ?? "info",
        delivered: diag.clientConnected && diag.readyState === 1,
        diagnostics: diag,
      };
    },
  },
};
