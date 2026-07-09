/**
 * Interaction-class tools (frontend -> Agent).
 *
 * Task 1/2/3 scope: `wait_for_response` is the SPIKE core — fully implemented
 * with long-blocking Promise semantics. `ask_choice` is a shell for now.
 */

import { z } from "zod";
import { waitForResponse } from "../state/store.js";
import { broadcast } from "../ws/server.js";
import type { ToolHandler } from "./types.js";

export const interactionTools: Record<string, { schema: z.ZodTypeAny; handler: ToolHandler }> = {
  wait_for_response: {
    schema: z.object({
      timeout: z
        .number()
        .int()
        .positive()
        .optional()
        .describe("Max wait in seconds. Default 300. Returns whatever is queued on timeout."),
    }),
    handler: async (args) => {
      const timeout = (args.timeout as number | undefined) ?? 300;
      // THIS is the spike: the Promise does not resolve until a WS event arrives
      // (or the timeout fires). The Agent call effectively hangs here.
      const messages = await waitForResponse(timeout);
      return { messages };
    },
  },

  ask_choice: {
    schema: z.object({
      question: z.string(),
      options: z.array(z.string()),
    }),
    handler: async (args) => {
      // 向前端广播 ask_choice,触发 ChoiceModal 弹出;然后阻塞等待用户选择。
      broadcast({ tool: "ask_choice", question: args.question, options: args.options });
      const messages = await waitForResponse(300);
      // 在返回的消息里找 choice 事件,提取用户选择的索引与文本
      const choice = messages.find((m) => m.event === "choice");
      if (choice) {
        return { selected: choice.index, text: choice.text, ok: true };
      }
      // 未找到(超时、取消或其他消息):返回空选择
      return { selected: null, text: null, ok: false };
    },
  },
};
