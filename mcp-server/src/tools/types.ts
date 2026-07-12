/** Shared types for tool registration. */

import { z, type ZodRawShape } from "zod";

/**
 * A tool handler receives validated args and returns a JSON-serialisable result object.
 *
 * args 类型用 `any` 而非 `Record<string, unknown>`:MCP SDK 在调用 handler 前
 * 已用 zod schema 做了运行时校验,编译期无法精确推断每个工具的字段类型,
 * 用 any 避免每个 handler 都要写类型断言。
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ToolHandler = (args: any) => Promise<Record<string, unknown>>;

/** Bundle of schema + handler used by the registry. */
export interface ToolDefinition {
  schema: z.ZodTypeAny;
  handler: ToolHandler;
}

export const conversationContextShape = {
  conversationKey: z.string().min(1).describe("MoeReview Agent conversation key returned by start_conversation or claim_session."),
  expectedSessionId: z.string().min(1).optional().describe("Optional guard. If provided, Hub rejects the call when the key is bound to another session."),
};

export function withConversationContext<T extends ZodRawShape>(shape: T): z.ZodObject<T & typeof conversationContextShape> {
  return z.object({
    ...conversationContextShape,
    ...shape,
  }) as z.ZodObject<T & typeof conversationContextShape>;
}
