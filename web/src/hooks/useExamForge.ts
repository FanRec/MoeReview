/**
 * useExamForge —— ExamForge 的 WebSocket 连接 hook。
 *
 * - 连接 ws://localhost:3456/ws
 * - 自动重连(指数退避,最大间隔 5s)
 * - 收到消息后按 tool 字段分发:show_toast 走 sonner,其余写入 zustand store
 * - 暴露 sendEvent 发送 Client -> Server 事件,以及连接状态
 */

import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { useExamForgeStore } from "../store";
import type { ClientEvent, ServerMessage, ToastType } from "../types";

const WS_URL = "ws://localhost:3456/ws";
const PAGES_URL = "http://localhost:3456/api/pages";
const INITIAL_BACKOFF_MS = 1000;
const MAX_BACKOFF_MS = 5000;

/** 根据 toastType 调用 sonner 对应方法 */
function showToast(text: string, type: ToastType): void {
  switch (type) {
    case "success":
      toast.success(text);
      break;
    case "warning":
      toast.warning(text);
      break;
    case "error":
      toast.error(text);
      break;
    default:
      toast.info(text);
      break;
  }
}

export function useExamForge() {
  // 持有当前 WebSocket 实例,供 sendEvent 使用
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    let disposed = false;
    let manualClose = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let backoff = INITIAL_BACKOFF_MS;

    // 指数退避调度重连
    function scheduleReconnect(): void {
      if (disposed || manualClose) return;
      const delay = Math.min(backoff, MAX_BACKOFF_MS);
      backoff = Math.min(backoff * 2, MAX_BACKOFF_MS);
      reconnectTimer = setTimeout(connect, delay);
    }

    function connect(): void {
      if (disposed) return;
      useExamForgeStore.getState().setConnectionStatus("connecting");
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        backoff = INITIAL_BACKOFF_MS;
        useExamForgeStore.getState().setConnectionStatus("connected");
        // 连接成功后请求初始会话列表,后端会回 sessions_update
        ws.send(JSON.stringify({ event: "list_sessions" }));
      };

      ws.onclose = () => {
        useExamForgeStore.getState().setConnectionStatus("disconnected");
        scheduleReconnect();
      };

      ws.onerror = () => {
        // 错误后由 onclose 触发重连,这里不额外处理
      };

      ws.onmessage = (e) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(typeof e.data === "string" ? e.data : "") as ServerMessage;
        } catch {
          return; // 忽略无法解析的帧
        }
        // show_toast 为副作用,直接走 sonner;其余分发到 store
        if (msg.tool === "show_toast") {
          showToast(msg.text, msg.toastType ?? "info");
        } else {
          useExamForgeStore.getState().dispatch(msg);
          // 收到工具消息(非瞬时消息、非会话列表推送)视为 Agent 正在处理
          if (msg.tool !== "sessions_update") {
            useExamForgeStore.getState().setAgentThinking(true);
          }
        }
      };
    }

    connect();

    return () => {
      disposed = true;
      manualClose = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      const ws = wsRef.current;
      if (ws) {
        // 摘掉 onclose,避免 cleanup 触发重连
        ws.onclose = null;
        ws.close();
      }
      wsRef.current = null;
    };
  }, []);

  useEffect(() => {
    let disposed = false;

    async function syncPages(): Promise<void> {
      try {
        const response = await fetch(PAGES_URL, { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as Pick<Extract<ServerMessage, { tool: "pages_update" }>, "pages">;
        if (disposed || !Array.isArray(data.pages)) return;

        const currentPages = useExamForgeStore.getState().pages;
        const newestLocal = currentPages[currentPages.length - 1]?.id;
        const newestRemote = data.pages[data.pages.length - 1]?.id;
        if (currentPages.length === data.pages.length && newestLocal === newestRemote) return;

        useExamForgeStore.getState().dispatch({ tool: "pages_update", pages: data.pages });
      } catch {
        // WebSocket 仍是主通道;轮询失败时保持当前 UI,等待下次。
      }
    }

    void syncPages();
    const timer = setInterval(() => {
      void syncPages();
    }, 1000);

    return () => {
      disposed = true;
      clearInterval(timer);
    };
  }, []);

  /** 发送事件给后端 */
  const sendEvent = useCallback((event: ClientEvent) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(event));
    }
    // 用户发出事件,清除上一轮 Agent 思考状态
    useExamForgeStore.getState().setAgentThinking(false);
  }, []);

  const connectionStatus = useExamForgeStore((s) => s.connectionStatus);

  return { sendEvent, connectionStatus };
}
