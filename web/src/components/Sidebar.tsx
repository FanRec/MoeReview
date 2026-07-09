/**
 * 侧边栏:顶部会话选择器 + 仪表盘/错题本/收藏视图。
 * - 顶部 .session-selector:显示当前会话名 + "切换"按钮,展开后显示 SessionList
 * - "仪表盘":渲染 dashboardWidgets;为空时显示"错题本""收藏"默认入口
 * - "错题本":WrongAnswersView
 * - "收藏":FavoritesView(切到 tab 时向后端请求收藏列表)
 */
import { useMemo, useState } from "react";
import { useExamForgeStore } from "../store";
import type { ClientEvent } from "../types";
import { FavoritesView } from "./FavoritesView";
import { SessionList } from "./SessionList";
import { WidgetRenderer } from "./WidgetRenderer";
import { WrongAnswersView } from "./WrongAnswersView";

type SidebarTab = "dashboard" | "wrong" | "favorites";

interface SidebarProps {
  /** 发送事件到后端的回调(透传给 WrongAnswersView / SessionList) */
  sendEvent: (event: ClientEvent) => void;
}

export function Sidebar({ sendEvent }: SidebarProps) {
  const [activeTab, setActiveTab] = useState<SidebarTab>("dashboard");
  // 控制会话列表展开/收起
  const [showSessionList, setShowSessionList] = useState(false);

  const dashboardWidgets = useExamForgeStore((s) => s.dashboardWidgets);
  const wrongCount = useExamForgeStore((s) => s.wrongAnswers.length);
  const favoritesCount = useExamForgeStore((s) => s.favorites.length);
  const sessions = useExamForgeStore((s) => s.sessions);
  const currentSessionId = useExamForgeStore((s) => s.currentSessionId);
  // 兜底:set_session_title 推送的标题
  const sessionTitle = useExamForgeStore((s) => s.sessionTitle);

  // 当前会话标题:优先从 sessions 列表匹配,否则回退到 sessionTitle
  const currentSessionTitle = useMemo(() => {
    const current = sessions.find((s) => s.id === currentSessionId);
    if (current) {
      return current.title?.trim() ? current.title : "未命名会话";
    }
    return sessionTitle || "未命名会话";
  }, [sessions, currentSessionId, sessionTitle]);

  const tabs: { key: SidebarTab; label: string; badge?: number }[] = [
    { key: "dashboard", label: "仪表盘" },
    { key: "wrong", label: "错题本", badge: wrongCount },
    { key: "favorites", label: "收藏", badge: favoritesCount },
  ];

  /** 切到某 tab:收藏 tab 时向后端请求最新收藏列表 */
  const handleTabClick = (key: SidebarTab) => {
    setActiveTab(key);
    if (key === "favorites") {
      sendEvent({ event: "get_favorites" });
    }
  };

  return (
    <aside className="sidebar">
      {/* 顶部会话选择器 */}
      <div className="session-selector">
        <div className="session-selector-main">
          <span
            className="session-selector-title"
            title={currentSessionTitle}
          >
            {currentSessionTitle}
          </span>
          <button
            type="button"
            className={`session-selector-toggle${showSessionList ? " active" : ""}`}
            onClick={() => setShowSessionList((v) => !v)}
            aria-expanded={showSessionList}
          >
            {showSessionList ? "收起" : "切换"}
          </button>
        </div>
        {showSessionList && (
          <div className="session-selector-panel">
            <SessionList sendEvent={sendEvent} />
          </div>
        )}
      </div>

      <nav className="sidebar-nav">
        {tabs.map((tab) => (
          <button
            type="button"
            key={tab.key}
            className={`sidebar-tab${activeTab === tab.key ? " active" : ""}`}
            onClick={() => handleTabClick(tab.key)}
          >
            <span className="sidebar-tab-label">{tab.label}</span>
            {tab.badge !== undefined && tab.badge > 0 && (
              <span className="sidebar-tab-badge">{tab.badge}</span>
            )}
          </button>
        ))}
      </nav>

      <div className="sidebar-body">
        {activeTab === "dashboard" && (
          <div className="sidebar-dashboard">
            {dashboardWidgets.length > 0 ? (
              dashboardWidgets.map((widget, i) => (
                <WidgetRenderer widget={widget} key={i} index={i} />
              ))
            ) : (
              <div className="sidebar-default-entries">
                <p className="sidebar-default-hint">暂无仪表盘数据</p>
                <button
                  type="button"
                  className="sidebar-default-entry"
                  onClick={() => setActiveTab("wrong")}
                >
                  错题本
                </button>
                <button
                  type="button"
                  className="sidebar-default-entry"
                  onClick={() => setActiveTab("favorites")}
                >
                  收藏
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === "wrong" && <WrongAnswersView sendEvent={sendEvent} />}

        {activeTab === "favorites" && <FavoritesView sendEvent={sendEvent} />}
      </div>
    </aside>
  );
}
