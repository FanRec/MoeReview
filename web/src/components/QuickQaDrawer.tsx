/**
 * 即时问答右侧抽屉。
 *
 * - 从右侧滑入(translateX + transition),宽约 400px,无遮罩(可边看卡片边问)
 * - 顶部:标题 + 关闭(×)+ 清空对话
 * - 中间:对话气泡(用户右对齐 accent / AI 左对齐 surface,支持 Markdown)
 *   - AI streaming 时显示打字光标 ▌
 *   - 加载中显示"思考中..."
 * - 底部:输入框 + 发送按钮(Enter 发送,Shift+Enter 换行)
 * - 完成后发 qa_history_append 事件到后端(Agent 可 get_qa_history 读取)
 *
 * 对话状态全部 local(InputBar 通过 pendingQuestion 把首条问题塞进来)。
 */

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Send, Trash2, X } from "lucide-react";
import type { ClientEvent, QuickQaConfig, QuickQaMessage } from "../types";
import { isQuickQaConfigured, streamChat, type ChatMessage } from "../services/quickQa";
import { MarkdownRenderer } from "./MarkdownRenderer";

export interface PendingQuestion {
  /** 自增 id,变化时触发发送 */
  id: number;
  /** 首条问题文本 */
  text: string;
}

interface QuickQaDrawerProps {
  /** 是否打开 */
  open: boolean;
  /** 关闭回调 */
  onClose: () => void;
  /** 由 InputBar 在即时问答模式下塞进来的首条问题(按 id 触发) */
  pendingQuestion: PendingQuestion | null;
  /** 当前配置(用于判断是否已配置,控制提示) */
  config: QuickQaConfig;
  /** 发送事件到后端(用于 qa_history_append) */
  sendEvent: (event: ClientEvent) => void;
  /** 打开配置面板 */
  onOpenSettings: () => void;
}

export function QuickQaDrawer({
  open,
  onClose,
  pendingQuestion,
  config,
  sendEvent,
  onOpenSettings,
}: QuickQaDrawerProps) {
  const [messages, setMessages] = useState<QuickQaMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);

  // messages 的镜像 ref:构建多轮上下文时读取最新值,避免闭包陈旧
  const messagesRef = useRef<QuickQaMessage[]>([]);
  messagesRef.current = messages;

  // 配置镜像 ref:流式中读最新
  const configRef = useRef(config);
  configRef.current = config;

  // 对话区滚动容器,新消息时自动滚到底
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // 抽屉打开时聚焦输入框
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const configured = isQuickQaConfigured(config);

  // 自动滚动到底
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, streaming, open]);

  // 抽屉打开时聚焦输入
  useEffect(() => {
    if (open) {
      // 等过渡帧后聚焦
      const t = setTimeout(() => inputRef.current?.focus(), 50);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [open]);

  /** 把对话历史转为 API messages(含可选 system 提示)
   *  - memory=true(默认):带完整历史,支持多轮追问
   *  - memory=false:每次独立问答,只含 system 提示 + 当前问题
   */
  function buildApiMessages(history: QuickQaMessage[]): ChatMessage[] {
    const apiMsgs: ChatMessage[] = [];
    const sys = configRef.current.systemPrompt?.trim();
    if (sys) apiMsgs.push({ role: "system", content: sys });

    // memory=false:只取最后一条(当前用户问题),不带历史
    // memory=true 或未配置(兼容旧逻辑):带完整历史
    const memoryOff = configRef.current.memory === false;
    const source = memoryOff ? history.slice(-1) : history;

    for (const m of source) {
      if (m.error) continue; // 出错消息不进入上下文
      apiMsgs.push({ role: m.role, content: m.content });
    }
    return apiMsgs;
  }

  /** 发送一个问题并流式接收回答 */
  async function sendQuestion(question: string) {
    const cfg = configRef.current;
    if (!isQuickQaConfigured(cfg)) return;
    const q = question.trim();
    if (!q) return;

    // 1. 追加用户消息 + 空 AI 占位
    const userMsg: QuickQaMessage = { role: "user", content: q };
    const aiMsg: QuickQaMessage = { role: "assistant", content: "", streaming: true };
    setMessages((prev) => [...prev, userMsg, aiMsg]);
    setStreaming(true);

    // 构建上下文:在已有历史 + 当前问题基础上
    const apiMessages = buildApiMessages([...messagesRef.current, userMsg]);

    let full = "";
    let failed = false;
    try {
      for await (const chunk of streamChat(cfg, apiMessages)) {
        full += chunk;
        // 更新最后一条(占位 AI 消息)的内容
        setMessages((prev) => {
          if (prev.length === 0) return prev;
          const next = prev.slice();
          const last = { ...next[next.length - 1] };
          last.content = full;
          next[next.length - 1] = last;
          return next;
        });
      }
    } catch (err) {
      failed = true;
      const msg = err instanceof Error ? err.message : String(err);
      setMessages((prev) => {
        if (prev.length === 0) return prev;
        const next = prev.slice();
        const last = { ...next[next.length - 1] };
        last.content = `请求出错:${msg}`;
        last.error = true;
        last.streaming = false;
        next[next.length - 1] = last;
        return next;
      });
    }

    setStreaming(false);

    // 2. 关闭占位的 streaming 标记
    if (!failed) {
      setMessages((prev) => {
        if (prev.length === 0) return prev;
        const next = prev.slice();
        const last = { ...next[next.length - 1] };
        last.streaming = false;
        next[next.length - 1] = last;
        return next;
      });

      // 3. 同步一份到后端 qa_memory.json(Agent 可读取)
      if (full.trim()) {
        sendEvent({
          event: "qa_history_append",
          question: q,
          answer: full,
          model: cfg.model,
        });
      }
    }
  }

  // 首条问题来自 InputBar 的 pendingQuestion(按 id 触发一次)
  useEffect(() => {
    if (!open || !pendingQuestion) return;
    void sendQuestion(pendingQuestion.text);
    // 仅依赖 id,避免重复触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuestion?.id, open]);

  const handleSend = () => {
    const value = input.trim();
    if (!value || streaming) return;
    setInput("");
    void sendQuestion(value);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter 发送,Shift+Enter 换行
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleClear = () => {
    if (streaming) return;
    setMessages([]);
  };

  return (
    <aside
      className={`qa-drawer${open ? " open" : ""}`}
      aria-hidden={!open}
      aria-label="即时问答"
    >
      <header className="qa-drawer-head">
        <span className="qa-drawer-title">即时问答</span>
        <div className="qa-drawer-head-actions">
          <button
            type="button"
            className="qa-drawer-icon-btn"
            onClick={handleClear}
            disabled={streaming || messages.length === 0}
            title="清空对话"
          >
            <Trash2 size={16} />
            <span>清空</span>
          </button>
          <button
            type="button"
            className="qa-drawer-icon-btn"
            onClick={onClose}
            title="关闭"
            aria-label="关闭"
          >
            <X size={18} />
          </button>
        </div>
      </header>

      {!configured ? (
        <div className="qa-drawer-empty">
          <p className="qa-drawer-empty-text">尚未配置即时问答。</p>
          <button
            type="button"
            className="qa-drawer-config-btn"
            onClick={onOpenSettings}
          >
            去配置
          </button>
        </div>
      ) : (
        <>
          <div className="qa-drawer-body" ref={scrollRef}>
            {messages.length === 0 ? (
              <div className="qa-drawer-placeholder">
                输入问题,直连 LLM 即时问答。
              </div>
            ) : (
              <div className="qa-drawer-msgs">
                {messages.map((m, i) => (
                  <div
                    key={i}
                    className={`qa-bubble qa-bubble-${m.role}${
                      m.error ? " qa-bubble-error" : ""
                    }`}
                  >
                    {m.role === "assistant" && !m.streaming && m.content ? (
                      <div className="md-body">
                        <MarkdownRenderer content={m.content} />
                      </div>
                    ) : m.role === "assistant" && m.streaming ? (
                      <span className="qa-bubble-streaming">
                        {m.content}
                        {m.content ? "" : "思考中..."}
                        <span className="qa-cursor">▌</span>
                      </span>
                    ) : (
                      m.content
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <footer className="qa-drawer-foot">
            <textarea
              ref={inputRef}
              className="qa-drawer-input"
              placeholder={streaming ? "思考中..." : "输入问题... (Enter 发送,Shift+Enter 换行)"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={2}
              disabled={streaming}
              spellCheck={false}
            />
            <button
              type="button"
              className="qa-drawer-send"
              onClick={handleSend}
              disabled={streaming || input.trim().length === 0}
            >
              <Send size={16} />
              <span>发送</span>
            </button>
          </footer>
        </>
      )}
    </aside>
  );
}
