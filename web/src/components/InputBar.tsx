/**
 * 底部输入栏:模式切换 + text input + 发送按钮。
 *
 * - 模式:问 Agent(默认,发 message 事件)/ 即时问答(前端直连 LLM,右侧抽屉)
 * - 问 Agent:Ctrl+Enter 发送 { event: "message", text },发后 toast"已记录"
 * - 即时问答:发送后自动打开右侧抽屉,把首条问题塞给抽屉
 * - 未配置 API Key 时,"即时问答"选项禁用,显示齿轮可打开配置
 */

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Bot, Send, Settings2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import type { ClientEvent, QuickQaConfig } from "../types";
import { isQuickQaConfigured, loadQuickQaConfig } from "../services/quickQa";
import { QuickQaDrawer, type PendingQuestion } from "./QuickQaDrawer";
import { QuickQaSettings } from "./QuickQaSettings";

type InputMode = "agent" | "quick";

interface InputBarProps {
  /** 发送事件到后端的回调(由 useExamForge 提供) */
  sendEvent: (event: ClientEvent) => void;
}

export function InputBar({ sendEvent }: InputBarProps) {
  const [text, setText] = useState("");
  const [focused, setFocused] = useState(false);
  // 模式:前端本地状态
  const [mode, setMode] = useState<InputMode>("agent");
  // 抽屉开关
  const [drawerOpen, setDrawerOpen] = useState(false);
  // 塞给抽屉的首条问题(按 id 触发)
  const [pendingQuestion, setPendingQuestion] = useState<PendingQuestion | null>(null);
  // 配置面板开关
  const [settingsOpen, setSettingsOpen] = useState(false);
  // 本地配置(用于判断即时问答是否可用)
  const [config, setConfig] = useState<QuickQaConfig>(() => loadQuickQaConfig());
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const quickReady = isQuickQaConfigured(config);

  const send = () => {
    const value = text.trim();
    if (!value) return;
    if (mode === "quick") {
      if (!quickReady) {
        setSettingsOpen(true);
        return;
      }
      setPendingQuestion({ id: Date.now(), text: value });
      setDrawerOpen(true);
      setText("");
      return;
    }
    sendEvent({ event: "message", text: value });
    setText("");
    toast.success("已记录");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    input.style.height = "0px";
    input.style.height = `${Math.min(input.scrollHeight, 144)}px`;
  }, [text]);

  const canSend = text.trim().length > 0;

  // 切换到即时问答:未配置则打开配置面板而非切换
  const switchMode = (next: InputMode) => {
    if (next === "quick" && !quickReady) {
      setSettingsOpen(true);
      return;
    }
    setMode(next);
  };

  const handleConfigChange = (cfg: QuickQaConfig) => {
    setConfig(cfg);
    // 配置清除后若正停留在即时问答模式,回退到 Agent 模式
    if (!isQuickQaConfigured(cfg) && mode === "quick") {
      setMode("agent");
      setDrawerOpen(false);
    }
  };

  return (
    <>
      <footer className={`input-bar${focused || text ? " is-active" : ""}`}>
        <div className="composer-shell">
          <div className="mode-switch" role="group" aria-label="输入模式">
          <button
            type="button"
            className={`mode-switch-btn${mode === "agent" ? " active" : ""}`}
            onClick={() => switchMode("agent")}
            aria-pressed={mode === "agent"}
          >
            <Bot size={15} />
            问 Agent
          </button>
          <button
            type="button"
            className={`mode-switch-btn${mode === "quick" ? " active" : ""}${
              !quickReady ? " disabled" : ""
            }`}
            onClick={() => switchMode("quick")}
            disabled={!quickReady}
            aria-pressed={mode === "quick"}
            title={quickReady ? "即时问答:前端直连 LLM" : "请先配置即时问答"}
          >
            <Sparkles size={15} />
            即时问答
          </button>
          <button
            type="button"
            className="mode-switch-gear"
            onClick={() => setSettingsOpen(true)}
            title="即时问答配置"
            aria-label="即时问答配置"
          >
            <Settings2 size={16} />
          </button>
        </div>

        <textarea
          ref={inputRef}
          className="input-field"
          placeholder={
            mode === "quick"
              ? "输入问题，即时获得回答"
              : "告诉 Agent 你想复习什么"
          }
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-label="消息输入"
          rows={1}
        />
        <button
          className="send-button"
          type="button"
          onClick={send}
          disabled={!canSend}
        >
          <Send size={17} />
          <span>发送</span>
        </button>
        </div>
      </footer>

      <QuickQaSettings
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onConfigChange={handleConfigChange}
      />

      {drawerOpen && <QuickQaDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        pendingQuestion={pendingQuestion}
        config={config}
        sendEvent={sendEvent}
        onOpenSettings={() => setSettingsOpen(true)}
      />}
    </>
  );
}
