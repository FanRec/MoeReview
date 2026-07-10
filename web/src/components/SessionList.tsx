/**
 * 会话列表组件。
 * 从 store 取 sessions / currentSessionId,渲染每个会话项:
 * - 标题(无标题显示"未命名会话")
 * - 最后访问时间(相对时间)
 * - 当前激活会话高亮(accent 色左边框)
 * - hover 显示删除按钮(×)
 *
 * 交互:
 * - 点击会话项 → 发送 switch_session
 * - 点击删除按钮 → 删除当前会话先拦截,其余发送 delete_session
 * - 底部"新建会话"按钮 → 发送 create_session(无标题)
 */
import type { CSSProperties } from "react";
import { Plus, Trash2 } from "lucide-react";
import { useExamForgeStore } from "../store";
import type { ClientEvent } from "../types";
import { formatRelativeTime } from "../utils/time";

interface SessionListProps {
  /** 发送事件到后端的回调 */
  sendEvent: (event: ClientEvent) => void;
}

export function SessionList({ sendEvent }: SessionListProps) {
  const sessions = useExamForgeStore((s) => s.sessions);
  const currentSessionId = useExamForgeStore((s) => s.currentSessionId);

  // 点击会话项:切换到该会话
  function handleSwitch(id: string): void {
    sendEvent({ event: "switch_session", id });
  }

  // 点击删除按钮:当前激活的不允许删,其余发送删除事件
  function handleDelete(id: string, isCurrent: boolean): void {
    if (isCurrent) {
      window.confirm("不能删除当前正在使用的会话");
      return;
    }
    sendEvent({ event: "delete_session", id });
  }

  // 点击新建会话:发送 create_session(无标题,后端用默认"Untitled session")
  function handleCreate(): void {
    sendEvent({ event: "create_session" });
  }

  return (
    <div className="session-list">
      {sessions.length === 0 ? (
        <p className="session-list-empty">暂无会话</p>
      ) : (
        <ul className="session-list-items">
          {sessions.map((session, i) => {
            const isCurrent = session.id === currentSessionId;
            const title = session.title?.trim() ? session.title : "未命名会话";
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

      <button
        type="button"
        className="session-create-btn"
        onClick={handleCreate}
      >
        <Plus size={15} />
        <span>新建会话</span>
      </button>
    </div>
  );
}
