import { z } from "zod";
import { withConversationContext, type ToolHandler } from "./types.js";
import { listSessions, readMeta, updateAgentConnection, withSessionContext } from "../state/sessions.js";
import { getAgentContext } from "../state/agentContext.js";
import { appendLearningPage } from "../state/persistence.js";
import { drainPendingMessages, hasPendingWaiter, queueLength, waitForResponseResult } from "../state/store.js";
import { getConversationBinding, listConversationReceipts } from "../state/bindings.js";
import { buildSessionSnapshot } from "./data.js";
import {
  broadcastAgentStatus,
  claimSessionForAgent,
  getHubDiagnostics,
  startConversationForAgent,
} from "../ws/server.js";

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function scoreReceiptMatch(
  receipt: { bindingState: string; workspace?: string; clientName?: string; title?: string; taskSummary?: string; lastUsedAt: number },
  input: { workspace?: string; clientName?: string; title?: string; taskSummary?: string },
): number {
  let score = 0;
  if (receipt.bindingState === "active" || receipt.bindingState === "disconnected") score += 10;
  if (receipt.bindingState === "replaced") score -= 100;
  if (receipt.bindingState === "deleted") score -= 100;
  if (input.workspace && receipt.workspace === input.workspace) score += 6;
  if (input.clientName && receipt.clientName === input.clientName) score += 4;
  if (input.title && receipt.title === input.title) score += 3;
  if (input.taskSummary && receipt.taskSummary && receipt.taskSummary.includes(input.taskSummary)) score += 2;
  return score + Math.min(Math.floor(receipt.lastUsedAt / 1_000_000_000), 1);
}

export const controlTools: Record<string, { schema: z.ZodTypeAny; handler: ToolHandler }> = {
  prepare_turn: {
    schema: withConversationContext({
      drainPending: z.boolean().optional().describe("Drain queued Web UI messages. Defaults to true when bound."),
      includeSnapshot: z.boolean().optional().describe("Include a compact session snapshot. Defaults to true when bound."),
      snapshotLimit: z.number().int().positive().max(20).optional().describe("Number of recent items in the compact snapshot."),
    }),
    handler: async (args) => {
      const ctx = getAgentContext();
      if (!ctx) return { ok: false, bound: false, error: "prepare_turn must run through MoeReview Hub" };

      const binding = ctx.conversationKey ? await getConversationBinding(ctx.conversationKey) : null;
      const bound = Boolean(binding && binding.status === "active");
      if (!bound || !binding) {
        return {
          ok: true,
          bound: false,
          agent: ctx,
          binding,
          pending: { messages: [], count: 0 },
          snapshot: null,
          instruction: "Bind first with start_conversation for new work or claim_session when the user provides a claim code.",
        };
      }

      const sessionId = binding.sessionId;
      const [session, messages, snapshot] = await Promise.all([
        readMeta(sessionId),
        args.drainPending === false ? Promise.resolve([]) : drainPendingMessages(sessionId),
        args.includeSnapshot === false
          ? Promise.resolve(null)
          : buildSessionSnapshot(sessionId, (args.snapshotLimit as number | undefined) ?? 3),
      ]);

      return {
        ok: true,
        bound: true,
        agent: ctx,
        binding,
        session,
        pending: { messages, count: messages.length },
        snapshot,
        instruction:
          messages.length > 0
            ? "Handle pending Web UI messages before creating new pages."
            : "Continue the current task. Use update_workspace for batched UI updates when possible.",
      };
    },
  },

  start_conversation: {
    schema: z.object({
      title: z.string().optional(),
      taskSummary: z.string().optional(),
    }),
    handler: async (args) => {
      const ctx = getAgentContext();
      if (!ctx) return { ok: false, error: "start_conversation must run through MoeReview Hub" };
      const binding = await startConversationForAgent(
        ctx.agentId,
        args.title as string | undefined,
        args.taskSummary as string | undefined,
      );
      const snapshot = await buildSessionSnapshot(binding.sessionId, 3);
      return {
        ok: true,
        ...binding,
        snapshot: {
          pageCount: (snapshot.pages as { count: number }).count,
          latestPageTitle: ((snapshot.pages as { latest?: { title?: string } }).latest?.title) ?? null,
          wrongAnswerCount: (snapshot.wrongAnswers as { count: number }).count,
          favoriteCount: (snapshot.favorites as { count: number }).count,
          suggestedNextStep: "Call get_session_snapshot before continuing if this is not a brand-new session.",
        },
        instruction: "This MCP connection is now bound. Continue using MoeReview tools normally.",
      };
    },
  },

  bind_conversation: {
    schema: withConversationContext({
    }),
    handler: async (args) => {
      const ctx = getAgentContext();
      if (!ctx) return { ok: false, error: "bind_conversation must run through MoeReview Hub" };
      return {
        ok: true,
        conversationKey: ctx.conversationKey,
        sessionId: ctx.boundSessionId,
        bindingState: "active",
      };
    },
  },

  claim_session: {
    schema: z.object({
      code: z.string(),
      title: z.string().optional(),
      taskSummary: z.string().optional(),
    }),
    handler: async (args) => {
      const ctx = getAgentContext();
      if (!ctx) return { ok: false, error: "claim_session must run through MoeReview Hub" };
      const binding = await claimSessionForAgent(
        ctx.agentId,
        String(args.code),
        args.title as string | undefined,
        args.taskSummary as string | undefined,
      );
      const snapshot = await buildSessionSnapshot(binding.sessionId, 3);
      return {
        ok: true,
        ...binding,
        snapshot: {
          pageCount: (snapshot.pages as { count: number }).count,
          latestPageTitle: ((snapshot.pages as { latest?: { title?: string } }).latest?.title) ?? null,
          wrongAnswerCount: (snapshot.wrongAnswers as { count: number }).count,
          favoriteCount: (snapshot.favorites as { count: number }).count,
          suggestedNextStep: "Call get_session_snapshot before continuing.",
        },
        instruction: "The current Agent conversation has claimed the MoeReview session.",
      };
    },
  },

  get_binding_status: {
    schema: withConversationContext({}),
    handler: async () => {
      const ctx = getAgentContext();
      if (!ctx) return { ok: false, bound: false, error: "get_binding_status must run through MoeReview Hub" };
      const binding = ctx.conversationKey ? await getConversationBinding(ctx.conversationKey) : null;
      return {
        ok: true,
        bound: Boolean(binding && binding.status === "active"),
        agent: ctx,
        binding,
      };
    },
  },

  inspect_conversation_receipts: {
    schema: z.object({
      workspace: z.string().optional(),
      clientName: z.string().optional(),
      title: z.string().optional(),
      taskSummary: z.string().optional(),
      limit: z.number().int().positive().max(20).optional(),
    }),
    handler: async (args) => {
      const receipts = await listConversationReceipts();
      const input = {
        workspace: (args.workspace as string | undefined) ?? process.cwd(),
        clientName: args.clientName as string | undefined,
        title: args.title as string | undefined,
        taskSummary: args.taskSummary as string | undefined,
      };
      const ranked = receipts
        .filter((receipt) => receipt.bindingState !== "replaced" && receipt.bindingState !== "deleted")
        .map((receipt) => ({
          ...receipt,
          matchScore: scoreReceiptMatch(receipt, input),
        }))
        .sort((a, b) => b.matchScore - a.matchScore || b.lastUsedAt - a.lastUsedAt);
      const limit = (args.limit as number | undefined) ?? 5;
      return {
        ok: true,
        receipts: ranked.slice(0, limit),
        count: ranked.length,
        instruction: ranked.length > 0 ? "Use the highest-score receipt, then verify it with get_binding_status." : "No recoverable receipt found; start a new conversation.",
      };
    },
  },

  bind_session: {
    schema: withConversationContext({
      sessionId: z.string().optional(),
    }),
    handler: async (args) => {
      const ctx = getAgentContext();
      if (!ctx) return { ok: false, error: "bind_session must run through MoeReview Hub" };
      const targetSessionId = args.sessionId ? String(args.sessionId) : ctx.boundSessionId;
      if (!targetSessionId) {
        return { ok: false, executed: false, errorCode: "SESSION_MISMATCH", error: "sessionId is required" };
      }
      if (ctx.boundSessionId && targetSessionId !== ctx.boundSessionId) {
        return { ok: false, executed: false, errorCode: "SESSION_MISMATCH", error: "bind_session cannot retarget another session" };
      }
      return { ok: true, sessionId: targetSessionId, bindingState: "active" };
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
      return {
        ok: true,
        bound: Boolean(ctx?.boundSessionId),
        agent: ctx,
        diagnostics: getHubDiagnostics(),
        session: ctx?.boundSessionId
          ? {
              id: ctx.boundSessionId,
              pendingWaiter: hasPendingWaiter(ctx.boundSessionId),
              queuedInMemory: queueLength(ctx.boundSessionId),
            }
          : null,
      };
    },
  },

  handoff_session: {
    schema: withConversationContext({
      sessionId: z.string(),
    }),
    handler: async (args) => {
      const ctx = getAgentContext();
      if (!ctx) return { ok: false, error: "handoff_session must run through MoeReview Hub" };
      const sessionId = String(args.sessionId);
      if (ctx.boundSessionId && sessionId !== ctx.boundSessionId) {
        return { ok: false, executed: false, errorCode: "SESSION_MISMATCH", error: "handoff_session no longer retargets conversations" };
      }
      return { ok: true, sessionId, bindingState: "active" };
    },
  },

  append_system_event: {
    schema: withConversationContext({
      title: z.string(),
      text: z.string(),
    }),
    handler: async (args) => {
      const ctx = getAgentContext();
      if (!ctx?.boundSessionId) return { ok: false, error: "no bound MoeReview session" };
      const sessionId = ctx.boundSessionId;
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
          bindingState: "active",
          agentId: ctx.agentId,
        conversationKey: ctx.conversationKey,
        lastSeenAt: Date.now(),
        });
        await broadcastAgentStatus(sessionId);
      }
      return { ok: true, page };
    },
  },

  get_pending_messages: {
    schema: withConversationContext({}),
    handler: async () => {
      const ctx = getAgentContext();
      if (!ctx?.boundSessionId) return { ok: false, error: "no bound MoeReview session", messages: [], count: 0 };
      const sessionId = ctx.boundSessionId;
      const messages = await drainPendingMessages(sessionId);
      return { ok: true, messages, count: messages.length };
    },
  },

  enter_standby: {
    schema: withConversationContext({
      reason: z.string().optional(),
      timeoutSeconds: z.number().int().positive().max(1800).optional(),
      maxMessages: z.number().int().positive().max(50).optional(),
      continueOnTimeout: z.boolean().optional(),
    }),
    handler: async (args) => {
      const startedAt = Date.now();
      const requestedTimeout = (args.timeoutSeconds as number | undefined) ?? 280;
      const maxMessages = (args.maxMessages as number | undefined) ?? 20;
      const result = await waitForResponseResult(requestedTimeout);
      const messages = result.messages;
      const shouldContinueWaiting = messages.length === 0 && result.timedOut && args.continueOnTimeout !== false;
      return {
        ok: true,
        reason: messages.length > 0 ? "message" : "timeout",
        standbyReason: args.reason ?? "waiting for user input",
        messages: messages.slice(0, maxMessages),
        count: messages.length,
        waitedSeconds: Math.round((Date.now() - startedAt) / 1000),
        requestedTimeoutSeconds: requestedTimeout,
        timeoutSeconds: result.timeoutSeconds,
        timedOut: result.timedOut,
        shouldContinueWaiting,
        instruction: shouldContinueWaiting
          ? "Call enter_standby again immediately if the Agent still needs live frontend input. Keep each call at or below 280 seconds."
          : "Handle the returned messages or continue the task.",
      };
    },
  },
};
