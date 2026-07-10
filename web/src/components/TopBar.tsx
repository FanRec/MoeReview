/**
 * 顶部栏:连接状态指示器 + 会话标题 + 学习计时器。
 *
 * 状态指示器:
 * - connecting → "连接中..."(灰色脉冲圆点)
 * - connected + agentThinking=false → "已连接"(绿色圆点)
 * - connected + agentThinking=true → "Agent 正在思考..."(蓝色脉冲圆点)
 * - disconnected → "未连接"(红色圆点)
 *
 * 学习计时器:纯前端,显示 mm:ss,支持开始/暂停/重置,
 * 状态持久化到 localStorage(刷新不丢失)。
 */
import { useEffect, useRef, useState } from "react";
import { useExamForgeStore } from "../store";
import { useTheme } from "../hooks/useTheme";
import { Focus, Home, Maximize2, Moon, Pause, Play, RotateCcw, Sun } from "lucide-react";
import { useWorkspaceStore } from "../workspaceStore";
import type { ClientEvent } from "../types";

/** 把秒数格式化为 mm:ss */
function formatTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

interface StatusMeta {
  text: string;
  className: string;
}

const TIMER_STORAGE_KEY = "examforge-study-timer";

interface TimerState {
  /** 是否在计时 */
  running: boolean;
  /** 之前累计的秒数(不含当前运行段) */
  accumulated: number;
  /** 当前运行段开始时间戳(ms),running=false 时为 null */
  startTime: number | null;
}

function loadTimerState(): TimerState {
  if (typeof window === "undefined") return { running: false, accumulated: 0, startTime: null };
  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return { running: false, accumulated: 0, startTime: null };
    const parsed = JSON.parse(raw) as Partial<TimerState>;
    return {
      running: Boolean(parsed.running),
      accumulated: Number(parsed.accumulated) || 0,
      startTime: parsed.startTime ?? null,
    };
  } catch {
    return { running: false, accumulated: 0, startTime: null };
  }
}

/** 学习计时器:开始/暂停 + 重置,持久化到 localStorage */
function StudyTimer() {
  const initial = useRef<TimerState>(loadTimerState());
  const [running, setRunning] = useState(initial.current.running);
  const [accumulated, setAccumulated] = useState(initial.current.accumulated);
  const [startTime, setStartTime] = useState<number | null>(
    initial.current.startTime,
  );
  // 用于触发每秒重渲染
  const [, setTick] = useState(0);

  // 每秒触发一次重渲染(运行时)
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);

  // 持久化
  useEffect(() => {
    const state: TimerState = { running, accumulated, startTime };
    window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
  }, [running, accumulated, startTime]);

  const elapsed =
    accumulated + (running && startTime ? (Date.now() - startTime) / 1000 : 0);

  /** 开始 / 暂停 */
  const toggle = () => {
    if (running) {
      // 暂停:把当前运行段累加到 accumulated
      if (startTime !== null) {
        setAccumulated((a) => a + (Date.now() - startTime) / 1000);
      }
      setStartTime(null);
      setRunning(false);
    } else {
      // 开始
      setStartTime(Date.now());
      setRunning(true);
    }
  };

  /** 重置 */
  const reset = () => {
    setRunning(false);
    setStartTime(null);
    setAccumulated(0);
  };

  return (
    <span className="study-timer" title="学习时长">
      <button
        type="button"
        className="study-timer-btn"
        onClick={toggle}
        aria-label={running ? "暂停" : "开始"}
      >
        {running ? <Pause size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
      </button>
      <span className="study-timer-time">{formatTime(elapsed)}</span>
      <button
        type="button"
        className="study-timer-btn study-timer-reset"
        onClick={reset}
        aria-label="重置"
        title="重置"
      >
        <RotateCcw size={14} />
      </button>
    </span>
  );
}

interface TopBarProps {
  sendEvent: (event: ClientEvent) => void;
}

export function TopBar({ sendEvent }: TopBarProps) {
  const connectionStatus = useExamForgeStore((s) => s.connectionStatus);
  const agentThinking = useExamForgeStore((s) => s.agentThinking);
  const sessionTitle = useExamForgeStore((s) => s.sessionTitle);
  const currentSessionId = useExamForgeStore((s) => s.currentSessionId);
  const sessions = useExamForgeStore((s) => s.sessions);
  const currentSession = useExamForgeStore((s) =>
    s.sessions.find((session) => session.id === s.currentSessionId),
  );
  const focusMode = useExamForgeStore((s) => s.focusMode);
  const toggleFocusMode = useExamForgeStore((s) => s.toggleFocusMode);
  const returnToWelcome = useExamForgeStore((s) => s.returnToWelcome);
  const closeQa = useWorkspaceStore((s) => s.closeQa);
  const { resolvedTheme, toggleTheme } = useTheme();

  function handleSessionSelect(sessionId: string): void {
    if (!sessionId) {
      returnToWelcome();
      return;
    }
    sendEvent({ event: "open_session", sessionId });
  }

  // 连接状态优先于 agentThinking:connecting/disconnected 时显示连接状态
  const agentStatus = currentSession?.agentConnection?.status ?? "offline";
  const status: StatusMeta =
    connectionStatus === "connecting"
      ? { text: "连接 Hub 中...", className: "status connecting" }
      : connectionStatus === "disconnected"
        ? { text: "Hub 未连接", className: "status disconnected" }
        : !currentSessionId
          ? { text: "Hub 已连接 · 欢迎页", className: "status connected" }
          : agentStatus === "waiting"
            ? { text: "Agent 等待回复", className: "status thinking" }
            : agentStatus === "working" || agentThinking
              ? { text: "Agent 生成中", className: "status thinking" }
              : agentStatus === "idle"
                ? { text: "Agent 空闲 · 可留言", className: "status connected" }
                : { text: "历史回看 · 未连接 Agent", className: "status disconnected" };

  return (
    <header className="topbar">
      <div className="topbar-title-group">
        <button
          type="button"
          className="topbar-home-btn"
          onClick={returnToWelcome}
          title="返回欢迎页"
          aria-label="返回欢迎页"
        >
          <Home size={15} />
        </button>
        <label className="session-switcher" title={sessionTitle || "MoeReview"}>
          <span className="sr-only">切换会话</span>
          <select
            className="session-title-select"
            value={currentSessionId}
            onChange={(event) => handleSessionSelect(event.target.value)}
            aria-label="切换会话"
          >
            <option value="">MoeReview</option>
            {sessions.map((session) => (
              <option key={session.id} value={session.id}>
                {session.title?.trim() || "未命名会话"}
              </option>
            ))}
          </select>
        </label>
        <span className={status.className}>
          <i className="dot" aria-hidden="true" />
          {status.text}
        </span>
      </div>
      <div className="topbar-tools">
        <StudyTimer />
        <button
          type="button"
          className={`topbar-icon-btn${focusMode ? " active" : ""}`}
          onClick={() => {
            if (!focusMode) closeQa();
            toggleFocusMode();
          }}
          title={focusMode ? "退出专注模式 (F)" : "进入专注模式 (F)"}
          aria-label="切换专注模式"
          aria-pressed={focusMode}
        >
          {focusMode ? <Focus size={18} /> : <Maximize2 size={18} />}
        </button>
        <button
          type="button"
          className="topbar-icon-btn"
          onClick={toggleTheme}
          title={resolvedTheme === "dark" ? "切换到浅色 (D)" : "切换到深色 (D)"}
          aria-label="切换深浅主题"
        >
          {resolvedTheme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </div>
    </header>
  );
}
