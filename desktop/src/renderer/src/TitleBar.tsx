// desktop/src/renderer/src/TitleBar.tsx
/**
 * 自定义标题栏(frameless 窗口)。
 * 简约 + 实用 + 萌:圆润按钮、柔和 hover、小爪印 logo。
 * 整栏可拖拽(-webkit-app-region: drag),按钮不可拖拽。
 */
import { useEffect, useState } from "react";

export function TitleBar(): React.ReactElement {
  const [isMaximized, setIsMaximized] = useState(false);
  const api = window.moereviewDesktop;

  useEffect(() => {
    void api.windowControls.isMaximized().then(setIsMaximized);
    const off = api.windowControls.onMaximizeChange(setIsMaximized);
    return off;
  }, [api]);

  return (
    <div className="mr-titlebar" role="banner">
      <div className="mr-titlebar-title">
        <span className="mr-titlebar-logo" aria-hidden="true">🐾</span>
        <span className="mr-titlebar-name">MoeReview</span>
      </div>
      <div className="mr-titlebar-controls">
        <button
          type="button"
          className="mr-titlebar-btn"
          onClick={() => void api.windowControls.minimize()}
          title="最小化"
          aria-label="最小化"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M1 5 H9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </button>
        <button
          type="button"
          className="mr-titlebar-btn"
          onClick={() => void api.windowControls.toggleMaximize()}
          title={isMaximized ? "还原" : "最大化"}
          aria-label={isMaximized ? "还原" : "最大化"}
        >
          {isMaximized ? (
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <rect x="1.5" y="3" width="5.5" height="5.5" stroke="currentColor" strokeWidth="1.1" fill="none" rx="0.8" />
              <path d="M3 3 V1.5 H8.5 V7 H7" stroke="currentColor" strokeWidth="1.1" fill="none" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
              <rect x="1" y="1" width="8" height="8" stroke="currentColor" strokeWidth="1.1" fill="none" rx="0.8" />
            </svg>
          )}
        </button>
        <button
          type="button"
          className="mr-titlebar-btn mr-titlebar-close"
          onClick={() => void api.windowControls.close()}
          title="最小化到托盘"
          aria-label="最小化到托盘"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
            <path d="M1.5 1.5 L8.5 8.5 M8.5 1.5 L1.5 8.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}
