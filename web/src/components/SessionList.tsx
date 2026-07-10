import type { CSSProperties } from "react";
import { Trash2 } from "lucide-react";
import { useExamForgeStore } from "../store";
import type { ClientEvent, SessionMeta } from "../types";
import { formatRelativeTime } from "../utils/time";

interface SessionListProps {
  sendEvent: (event: ClientEvent) => void;
}

function getAgentStatus(session: SessionMeta): { text: string; online: boolean } | null {
  const status = session.agentConnection?.status ?? "offline";
  if (status === "idle") return { text: "Agent 空闲", online: true };
  if (status === "waiting") return { text: "等待回复", online: true };
  if (status === "working") return { text: "生成中", online: true };
  if (status === "disconnected") return { text: "已断开", online: false };
  return null;
}

export function SessionList({ sendEvent }: SessionListProps) {
  const sessions = useExamForgeStore((s) => s.sessions);
  const currentSessionId = useExamForgeStore((s) => s.currentSessionId);

  function handleSwitch(id: string): void {
    sendEvent({ event: "open_session", sessionId: id });
  }

  function handleDelete(id: string, isCurrent: boolean): void {
    if (isCurrent) {
      window.confirm("不能删除当前正在查看的会话。");
      return;
    }
    sendEvent({ event: "delete_session", id });
  }

  return (
    <div className="session-list">
      {sessions.length === 0 ? (
        <p className="session-list-empty">暂无历史会话。启动 Agent 后会自动创建或绑定会话。</p>
      ) : (
        <ul className="session-list-items">
          {sessions.map((session, i) => {
            const isCurrent = session.id === currentSessionId;
            const title = session.title?.trim() || "未命名会话";
            const agent = getAgentStatus(session);

            return (
              <li
                key={session.id}
                className={`session-item${isCurrent ? " active" : ""}`}
                style={{ "--i": i } as CSSProperties}
              >
                <button
                  type="button"
                  className="session-item-main"
                  onClick={() => handleSwitch(session.id)}
                >
                  <span className="session-item-title">{title}</span>
                  {agent && (
                    <span className={`session-agent-badge ${agent.online ? "online" : "offline"}`}>
                      {agent.text}
                    </span>
                  )}
                  <span className="session-item-time">
                    {formatRelativeTime(session.last_access)}
                  </span>
                </button>
                <button
                  type="button"
                  className="session-item-delete"
                  title="删除会话"
                  aria-label="删除会话"
                  onClick={() => handleDelete(session.id, isCurrent)}
                >
                  <Trash2 size={14} />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
