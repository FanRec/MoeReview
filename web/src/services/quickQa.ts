/**
 * 即时问答 LLM 调用服务。
 *
 * - 直连 OpenAI 兼容的 /chat/completions(原生 fetch + ReadableStream 手动解析 SSE)
 * - 不装额外依赖(openai sdk 等)
 * - API Key 只存 localStorage,不经过后端 / MCP
 * - 提供配置的读取 / 保存 / 清除助手
 */

import type { QuickQaConfig } from "../types";

/** localStorage key */
const CONFIG_KEY = "examforge-quick-qa-config";

/** 默认配置(DeepSeek 风格) */
export const DEFAULT_QUICK_QA_CONFIG: QuickQaConfig = {
  baseUrl: "https://api.deepseek.com/v1",
  apiKey: "",
  model: "deepseek-chat",
  systemPrompt: "",
  memory: true,
  thinkingEnabled: false,
  thinkingEffort: "medium",
};

export type ThinkingEffort = NonNullable<QuickQaConfig["thinkingEffort"]>;

export type ChatStreamChunk =
  | { type: "reasoning"; text: string }
  | { type: "content"; text: string };

const MARKDOWN_OUTPUT_CONTRACT = `请始终使用标准 GitHub Flavored Markdown 输出回答。
数学公式优先使用 KaTeX 兼容定界符：行内公式使用 $...$，独立公式使用单独成行的 $$...$$。
也支持 \\(...\\) 和 \\[...\\]，但不要使用普通方括号包裹公式，也不要把公式放进代码块。`;

export function buildQuickQaSystemPrompt(customPrompt?: string): string {
  const custom = customPrompt?.trim();
  return custom ? `${MARKDOWN_OUTPUT_CONTRACT}\n\n${custom}` : MARKDOWN_OUTPUT_CONTRACT;
}

/** 聊天消息(发给 API 的最小结构) */
export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

/**
 * 读取本地配置;无配置返回默认值(baseUrl/model 取默认,apiKey 为空)。
 */
export function loadQuickQaConfig(): QuickQaConfig {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return { ...DEFAULT_QUICK_QA_CONFIG };
    const parsed = JSON.parse(raw) as Partial<QuickQaConfig>;
    return {
      baseUrl: parsed.baseUrl?.trim() || DEFAULT_QUICK_QA_CONFIG.baseUrl,
      model: parsed.model?.trim() || DEFAULT_QUICK_QA_CONFIG.model,
      apiKey: parsed.apiKey ?? "",
      systemPrompt: parsed.systemPrompt,
      // 兼容旧配置(无 memory 字段时默认 true,保持原行为)
      memory: parsed.memory === false ? false : true,
      thinkingEnabled: parsed.thinkingEnabled === true,
      thinkingEffort: isThinkingEffort(parsed.thinkingEffort) ? parsed.thinkingEffort : "medium",
    };
  } catch {
    return { ...DEFAULT_QUICK_QA_CONFIG };
  }
}

/** 保存配置到 localStorage。 */
export function saveQuickQaConfig(config: QuickQaConfig): void {
  const next: QuickQaConfig = {
    baseUrl: config.baseUrl.trim() || DEFAULT_QUICK_QA_CONFIG.baseUrl,
    apiKey: config.apiKey.trim(),
    model: config.model.trim() || DEFAULT_QUICK_QA_CONFIG.model,
    systemPrompt: config.systemPrompt?.trim() || "",
    memory: config.memory === false ? false : true,
    thinkingEnabled: config.thinkingEnabled === true,
    thinkingEffort: isThinkingEffort(config.thinkingEffort) ? config.thinkingEffort : "medium",
  };
  localStorage.setItem(CONFIG_KEY, JSON.stringify(next));
}

/** 清除本地配置。 */
export function clearQuickQaConfig(): void {
  localStorage.removeItem(CONFIG_KEY);
}

/** 判断配置是否可用于发请求(必须有 apiKey 且 baseUrl/model 非空)。 */
export function isQuickQaConfigured(config: QuickQaConfig): boolean {
  return (
    config.apiKey.trim().length > 0 &&
    config.baseUrl.trim().length > 0 &&
    config.model.trim().length > 0
  );
}

/** 规整 baseUrl:去掉结尾斜杠,便于后续 `${baseUrl}/chat/completions` 拼接。 */
function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

function isThinkingEffort(value: unknown): value is ThinkingEffort {
  return value === "low" || value === "medium" || value === "high";
}

export function buildChatRequestBody(
  config: QuickQaConfig,
  messages: ChatMessage[],
  stream: boolean,
): Record<string, unknown> {
  const body: Record<string, unknown> = { model: config.model, messages, stream };
  if (config.thinkingEnabled) {
    body.reasoning_effort = isThinkingEffort(config.thinkingEffort)
      ? config.thinkingEffort
      : DEFAULT_QUICK_QA_CONFIG.thinkingEffort;
  }
  return body;
}

export async function testQuickQaConnection(config: QuickQaConfig): Promise<void> {
  if (!isQuickQaConfigured(config)) throw new Error("请先填写 Base URL、API Key 和模型名");
  const response = await fetch(`${normalizeBaseUrl(config.baseUrl)}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...buildChatRequestBody(config, [{ role: "user", content: "ping" }], false),
      max_tokens: 1,
    }),
  });
  if (response.ok) return;
  const detail = await response.text().catch(() => "");
  throw new Error(`HTTP ${response.status}${detail ? ` - ${detail.slice(0, 180)}` : ""}`);
}

/**
 * 以流式方式调用 OpenAI 兼容的 /chat/completions。
 *
 * yield 增量文本块(delta.content),调用方拿到后追加到 AI 消息上即可实现逐字显示。
 *
 * 错误处理:
 * - HTTP 非 200:抛 `Error(包含状态码 + 响应体片段)`
 * - body 为空:抛 Error
 * - 网络中断:fetch 自身 reject,会被 try/catch 转成 Error 抛出
 *
 * @param config  本地配置
 * @param messages 对话消息数组(含可选 system 提示)
 */
export async function* streamChat(
  config: QuickQaConfig,
  messages: ChatMessage[],
  signal?: AbortSignal,
): AsyncGenerator<ChatStreamChunk, void, unknown> {
  const url = `${normalizeBaseUrl(config.baseUrl)}/chat/completions`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    },
    body: JSON.stringify(buildChatRequestBody(config, messages, true)),
    signal,
  });

  if (!res.ok || !res.body) {
    // 尝试读取错误文本给用户更明确的信息
    let detail = "";
    try {
      detail = await res.text();
    } catch {
      /* 忽略 */
    }
    throw new Error(
      `请求失败:HTTP ${res.status}${detail ? ` — ${detail.slice(0, 300)}` : ""}`,
    );
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  // SSE 缓冲:按行累积,事件以空行分隔
  let buffer = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      // 按行切分,最后一段可能不完整,留到下次
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const rawLine of lines) {
        const line = rawLine.replace(/\r$/, "");
        // 只处理 data: 开头的行,忽略注释(:)和事件名(event:)
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        if (payload === "[DONE]") return;

        try {
          const json = JSON.parse(payload) as {
            choices?: Array<{
              delta?: { content?: string; reasoning_content?: string; reasoning?: string };
              finish_reason?: string | null;
            }>;
          };
          const delta = json.choices?.[0]?.delta;
          const reasoning = delta?.reasoning_content ?? delta?.reasoning;
          if (reasoning) yield { type: "reasoning", text: reasoning };
          if (delta?.content) yield { type: "content", text: delta.content };
        } catch {
          // 单行 JSON 解析失败,跳过,继续后续行
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
}
