/**
 * 收藏视图。
 * - 顶部统计:收藏总数
 * - 列表展示:题干(截断)、答案、收藏时间
 * - 每条收藏:"重做"按钮发 review_request,"移除"按钮发 toggle_favorite(后端再推 favorites_update)
 * - 空状态:"还没有收藏,在题目上点 ⭐ 即可收藏"
 *
 * 样式复用 .wrong-* 类(错题本同构),避免新增 CSS。
 */
import { useExamForgeStore } from "../store";
import { Bookmark } from "lucide-react";
import type { ClientEvent } from "../types";

interface FavoritesViewProps {
  /** 发送事件到后端的回调(重做 / 移除收藏) */
  sendEvent: (event: ClientEvent) => void;
}

/** 把 unknown 安全转为可展示字符串 */
function stringify(value: unknown): string {
  if (value === undefined || value === null) return "—";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** 截断题干到指定长度 */
function truncate(text: string, max = 60): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…`;
}

/** 格式化时间戳 */
function formatTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function FavoritesView({ sendEvent }: FavoritesViewProps) {
  const favorites = useExamForgeStore((s) => s.favorites);

  if (favorites.length === 0) {
    return (
      <div className="wrong-empty">
        <Bookmark size={22} aria-hidden="true" />
        <p className="wrong-empty-hint">还没有收藏</p>
      </div>
    );
  }

  return (
    <div className="wrong-view">
      <div className="wrong-stats">
        <div className="wrong-stat-item">
          <span className="wrong-stat-num">{favorites.length}</span>
          <span className="wrong-stat-label">已收藏</span>
        </div>
      </div>

      <ul className="wrong-list">
        {favorites.map((item, i) => (
          <li className="wrong-item" key={`${item.id}-${i}`}>
            <div className="wrong-item-head">
              <span className="wrong-item-question" title={item.question}>
                {truncate(item.question)}
              </span>
              <span className="wrong-item-reason">收藏</span>
            </div>
            <div className="wrong-item-body">
              <div className="wrong-item-row">
                <span className="wrong-item-row-label">答案</span>
                <code className="wrong-item-row-value">{stringify(item.answer)}</code>
              </div>
            </div>
            <div className="wrong-item-foot">
              <span className="wrong-item-time">{formatTime(item.timestamp)}</span>
              <div className="wrong-item-actions">
                <button
                  type="button"
                  className="wrong-btn wrong-btn-redo"
                  onClick={() =>
                    sendEvent({ event: "review_request", data: [item.question] })
                  }
                >
                  重做
                </button>
                <button
                  type="button"
                  className="wrong-btn wrong-btn-remove"
                  onClick={() =>
                    sendEvent({
                      event: "toggle_favorite",
                      question_id: item.id,
                      question: item.question,
                      answer: item.answer,
                    })
                  }
                >
                  移除
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
