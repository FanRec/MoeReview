import { z } from "zod";
import type { ToolHandler } from "./types.js";
import {
  createSession,
  listSessions,
  updateAgentConnection,
  withSessionContext,
} from "../state/sessions.js";
import { getAgentContext } from "../state/agentContext.js";
import { appendLearningPage } from "../state/persistence.js";
import { drainPendingMessages, hasPendingWaiter, queueLength, waitForResponse } from "../state/store.js";
import {
  bindAgentToSession,
  broadcastAgentStatus,
  getHubDiagnostics,
} from "../ws/server.js";

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export const controlTools: Record<string, { schema: z.ZodTypeAny; handler: ToolHandler }> = {
  bind_session: {
    schema: z.object({
      sessionId: z.string().optional(),
      title: z.string().optional(),
      create: z.boolean().optional(),
    }),
    handler: async (args) => {
      const ctx = getAgentContext();
      if (!ctx) return { ok: false, error: "bind_session must run through MoeReview Hub" };

      const session = args.create
        ? await createSession(args.title as string | undefined)
        : args.sessionId
          ? { id: String(args.sessionId) }
          : { id: ctx.boundSessionId };

      await bindAgentToSession(ctx.agentId, session.id);
      return { ok: true, sessionId: session.id };
    },
  },

  list_sessions: {
    schema: z.object({}),
    handler: async () => {
      const sessions = await listSessions();
      return { sessions, count: sessions.length };
    },
  },

  get_connection_status: {
    schema: z.object({}),
    handler: async () => {
      const ctx = getAgentContext();
      const sessionId = ctx?.boundSessionId ?? "default";
      return {
        ok: true,
        agent: ctx,
        diagnostics: getHubDiagnostics(),
        session: {
          id: sessionId,
          pendingWaiter: hasPendingWaiter(sessionId),
          queuedInMemory: queueLength(sessionId),
        },
      };
    },
  },

  handoff_session: {
    schema: z.object({
      sessionId: z.string(),
    }),
    handler: async (args) => {
      const ctx = getAgentContext();
      if (!ctx) return { ok: false, error: "handoff_session must run through MoeReview Hub" };
      const sessionId = String(args.sessionId);
      await bindAgentToSession(ctx.agentId, sessionId);
      return { ok: true, sessionId };
    },
  },

  append_system_event: {
    schema: z.object({
      title: z.string(),
      text: z.string(),
    }),
    handler: async (args) => {
      const ctx = getAgentContext();
      const sessionId = ctx?.boundSessionId ?? "default";
      const page = await withSessionContext(sessionId, () =>
        appendLearningPage({
          id: makeId("page_system"),
          title: String(args.title),
          summary: String(args.text).slice(0, 140),
          kind: "system",
          content: { text: String(args.text) },
          createdAt: new Date().toISOString(),
          source: "system",
          status: "published",
          revision: 1,
        }),
      );
      if (ctx) {
        await updateAgentConnection(sessionId, {
          status: "idle",
          agentId: ctx.agentId,
          lastSeenAt: Date.now(),
        });
        await broadcastAgentStatus(sessionId);
      }
      return { ok: true, page };
    },
  },

  get_pending_messages: {
    schema: z.object({}),
    handler: async () => {
      const ctx = getAgentContext();
      const sessionId = ctx?.boundSessionId ?? "default";
      const messages = await drainPendingMessages(sessionId);
      return { ok: true, messages, count: messages.length };
    },
  },

  enter_standby: {
    schema: z.object({
      reason: z.string().optional(),
      timeoutSeconds: z.number().int().positive().max(1800).optional(),
      maxMessages: z.number().int().positive().max(50).optional(),
    }),
    handler: async (args) => {
      const startedAt = Date.now();
      const timeout = (args.timeoutSeconds as number | undefined) ?? 600;
      const maxMessages = (args.maxMessages as number | undefined) ?? 20;
      const messages = await waitForResponse(timeout);
      return {
        ok: true,
        reason: messages.length > 0 ? "message" : "timeout",
        standbyReason: args.reason ?? "waiting for user input",
        messages: messages.slice(0, maxMessages),
        count: messages.length,
        waitedSeconds: Math.round((Date.now() - startedAt) / 1000),
      };
    },
  },
};
